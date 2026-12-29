/** Keeps records.json: the best runs of each open board, the players with the most points, and the newest runs. */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readMap, roomOf } from 'cs-movement-course';
import { BoardFolder } from 'cs-movement-course/board';
import { OTHER_TICK_RATE, RECORDS_FILE, RECORDS_LIMITS, RECORDS_VERSION, USUAL_TICK_RATE } from './config.ts';
import { pointsFor } from './points.ts';

type Mode = Extract<ReturnType<typeof readMap>, { readonly ok: true }>['map']['mode'];
type OpenBoard = Awaited<ReturnType<BoardFolder['boards']>>['boards'][number];
type ListName = 'pro' | 'tp';

interface Entry {
  readonly id: number;
  readonly login: string;
  readonly ticks: number;
  readonly teleports: number;
  readonly issue: number;
  readonly day: string;
}

interface List {
  readonly count: number;
  readonly best: readonly Entry[];
}

interface MapRecords {
  readonly map: string;
  readonly title: string;
  readonly mode: Mode;
  readonly mapVersion: number;
  readonly hash: string;
  readonly tickRate: number;
  readonly lists: { readonly pro: List; readonly tp: List | null };
}

/** A run with its place, and how late it came to its map. */
interface Placed {
  readonly map: string;
  readonly list: ListName;
  readonly place: number;
  readonly points: number;
  readonly order: number;
  readonly entry: Entry;
}

/** A place that a player has points for. */
type Source = Pick<Placed, 'map' | 'list' | 'place' | 'points'> & Pick<Entry, 'ticks'>;

interface Player {
  readonly id: number;
  readonly login: string;
  readonly points: number;
  readonly records: number;
  readonly maps: number;
  readonly runs: number;
  /** The places that gave the most points. */
  readonly from: readonly Source[];
}

function compare<Value extends string | number>(a: Value, b: Value): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Reads the file itself, because older versions of the package know no tick rate of a map. */
function tickRateOf(text: string): number {
  const file: unknown = JSON.parse(text);
  return typeof file === 'object' && file !== null && 'tickRate' in file && file.tickRate === OTHER_TICK_RATE ? OTHER_TICK_RATE : USUAL_TICK_RATE;
}

function listFrom(placed: readonly Placed[], list: ListName): List {
  const runs = placed.filter((run) => run.list === list);
  return { count: runs.length, best: runs.slice(0, RECORDS_LIMITS.best).map(({ entry }) => entry) };
}

/** Goes by the files of the runs, because a board only shows the first 100 of a list. Null for a map that can not be read. */
async function readRecords(root: string, folder: BoardFolder, { map: name, mapVersion = 1, hash }: OpenBoard): Promise<{ readonly records: MapRecords; readonly placed: readonly Placed[] } | null> {
  const text = await readFile(join(root, 'maps', `${name}.json`), 'utf8');
  const reading = readMap(text);
  if (!reading.ok) return null;
  const { title, mode } = reading.map;
  const tickRate = tickRateOf(text);
  const hasTeleports = roomOf(name, reading.map).checkpoints === true;
  // The same order as on the board: of two equal runs the one that was there first is better.
  const runs = (await folder.runs(hash)).filter((run) => run.tickRate === tickRate).toSorted((a, b) => a.ticks - b.ticks || a.order - b.order);
  const placed = (['pro', 'tp'] as const).flatMap((list) =>
    list === 'tp' && !hasTeleports
      ? []
      : runs
          .filter(({ teleports }) => (teleports > 0) === (list === 'tp'))
          .map(({ user: { id, login }, ticks, teleports, issue, day, order }, index, { length }): Placed => {
            const place = index + 1;
            return { map: name, list, place, points: pointsFor(list, place, length), order, entry: { id, login, ticks, teleports, issue, day } };
          }),
  );
  const lists = { pro: listFrom(placed, 'pro'), tp: hasTeleports ? listFrom(placed, 'tp') : null };
  return { records: { map: name, title, mode, mapVersion, hash, tickRate, lists }, placed };
}

/**
 * All runs, the newest first. `order` only counts within a map, so between two maps the day decides, and then the
 * number of the issue. Within a map a later run never comes after an earlier one, also when its issue is an old one.
 */
function newestFirst(maps: readonly (readonly Placed[])[]): readonly Placed[] {
  return maps
    .flatMap((placed) => {
      let [day, issue] = ['', 0];
      // From the oldest on: no run counts as older than one that was there before it.
      return placed
        .toSorted((a, b) => a.order - b.order)
        .map((run) => {
          if (run.entry.day > day) [day, issue] = [run.entry.day, run.entry.issue];
          else issue = Math.max(issue, run.entry.issue);
          return { run, day, issue };
        });
    })
    .toSorted((a, b) => compare(b.day, a.day) || b.issue - a.issue || compare(a.run.map, b.run.map) || b.run.order - a.run.order)
    .map(({ run }) => run);
}

function bestSources(runs: readonly Placed[]): readonly Source[] {
  return runs
    .toSorted((a, b) => b.points - a.points || a.place - b.place || compare(a.map, b.map) || compare(a.list, b.list))
    .slice(0, RECORDS_LIMITS.from)
    .map(({ map, list, place, points, entry: { ticks } }) => ({ map, list, place, points, ticks }));
}

/** Goes by the number of an account. The name is that of the newest run, because people can change it. */
function rankPlayers(newest: readonly Placed[]): readonly Player[] {
  const runsOf = Map.groupBy(newest, ({ entry }) => entry.id);
  return [...runsOf]
    .map(([id, runs]) => ({
      id,
      login: runs[0]?.entry.login ?? '',
      points: runs.reduce((sum, { points }) => sum + points, 0),
      records: runs.filter(({ place }) => place === 1).length,
      maps: new Set(runs.map(({ map }) => map)).size,
      runs: runs.length,
      placed: runs,
    }))
    .toSorted((a, b) => b.points - a.points || b.records - a.records || b.maps - a.maps || compare(a.login.toLowerCase(), b.login.toLowerCase()) || a.id - b.id)
    .slice(0, RECORDS_LIMITS.players)
    .map(({ placed, ...player }) => ({ ...player, from: bestSources(placed) }));
}

/** Returns the path of the file when it changed. A map with a file that can not be read is left out. */
export async function writeRecords(root: string): Promise<readonly string[]> {
  const folder = new BoardFolder(root);
  const { boards } = await folder.boards();
  const open = boards.filter(({ isOpen }) => isOpen).toSorted((a, b) => compare(a.map, b.map) || compare(a.hash, b.hash));
  const maps: MapRecords[] = [];
  const runs: (readonly Placed[])[] = [];
  for (const board of open) {
    const found = await readRecords(root, folder, board).catch(() => null);
    if (found === null) continue;
    maps.push(found.records);
    runs.push(found.placed);
  }
  const all = newestFirst(runs);
  const newest = all.slice(0, RECORDS_LIMITS.newest).map(({ map, list, place, entry }) => ({ map, list, place, ...entry }));
  const text = `${JSON.stringify({ version: RECORDS_VERSION, maps, players: rankPlayers(all), newest }, null, 2)}\n`;
  const file = join(root, RECORDS_FILE);
  if ((await readFile(file, 'utf8').catch(() => null)) === text) return [];
  await writeFile(file, text);
  return [RECORDS_FILE];
}
