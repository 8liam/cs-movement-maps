/** Makes a small repository of boards for each test, and looks at the records of it. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { readMap } from 'cs-movement-course';
import { BoardFolder, syncBoards } from 'cs-movement-course/board';
import { writeRecords } from '../scripts/lib/records.ts';

type RunFile = Parameters<BoardFolder['writeRun']>[0];

const MAPS = resolve(import.meta.dirname, '..', 'maps', '8liam');
const KZ = 'some-one/crates';
const BHOP = 'some-one/hops';
const FIRST_DAY = '2026-12-01';
const NEXT_DAY = '2026-12-02';

let base: string;
let root: string;
let folder: BoardFolder;
let kz: string;
let bhop: string;
let count = 0;

async function hashOf(map: string): Promise<string> {
  const board = (await folder.boards()).boards.find((other) => other.map === map && other.isOpen);
  assert.ok(board);
  return board.hash;
}

async function run(map: string, id: number, ticks: number, more: Partial<RunFile> = {}): Promise<string> {
  count++;
  const hash = map === KZ ? kz : bhop;
  return folder.writeRun({
    version: 1,
    user: { id, login: `person-${id}` },
    issue: count,
    order: count,
    day: FIRST_DAY,
    map,
    hash,
    tickRate: 128,
    ticks,
    falls: 0,
    teleports: 0,
    print: 'a'.repeat(64),
    data: 'x',
    ...more,
  });
}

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
interface Source {
  readonly map: string;
  readonly list: string;
  readonly place: number;
  readonly points: number;
  readonly ticks: number;
}
interface Records {
  readonly version: number;
  readonly maps: readonly { readonly map: string; readonly mapVersion: number; readonly hash: string; readonly tickRate: number; readonly lists: { readonly pro: List; readonly tp: List | null } }[];
  readonly players: readonly { readonly id: number; readonly login: string; readonly points: number; readonly records: number; readonly maps: number; readonly runs: number; readonly from: readonly Source[] }[];
  readonly newest: readonly (Entry & { readonly map: string; readonly list: string; readonly place: number })[];
}

async function records(): Promise<Records> {
  await writeRecords(root);
  return JSON.parse(await readFile(join(root, 'records.json'), 'utf8')) as Records;
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'records-test-'));
});

after(() => rm(base, { recursive: true, force: true }));

beforeEach(async () => {
  root = await mkdtemp(join(base, 'root-'));
  folder = new BoardFolder(root);
  count = 0;
  await mkdir(join(root, 'maps', 'some-one'), { recursive: true });
  for (const [from, to] of [['crate-steps', KZ], ['first-hops', BHOP]] as const) await writeFile(join(root, 'maps', `${to}.json`), await readFile(join(MAPS, `${from}.json`)));
  assert.deepEqual((await syncBoards(root)).problems, []);
  [kz, bhop] = [await hashOf(KZ), await hashOf(BHOP)];
});

test('maps nobody played are there, and only KZ has a list with teleports', async () => {
  const empty = { count: 0, best: [] };
  assert.deepEqual(await records(), {
    version: 1,
    maps: [
      { map: KZ, title: 'Crate steps', mode: 'kz', mapVersion: 1, hash: kz, tickRate: 128, lists: { pro: empty, tp: empty } },
      { map: BHOP, title: 'First hops', mode: 'bhop', mapVersion: 1, hash: bhop, tickRate: 128, lists: { pro: empty, tp: null } },
    ],
    players: [],
    newest: [],
  });
});

test('runs with and without teleports have places of their own', async () => {
  await run(KZ, 1, 900);
  await run(KZ, 2, 800);
  await run(KZ, 3, 800);
  await run(KZ, 1, 500, { teleports: 2 });
  await run(KZ, 4, 100, { tickRate: 64 });
  const { maps, newest } = await records();
  assert.deepEqual(maps[0]?.lists.pro.best.map(({ id }) => id), [2, 3, 1]);
  assert.deepEqual(maps[0]?.lists.tp, { count: 1, best: [{ id: 1, login: 'person-1', ticks: 500, teleports: 2, issue: 4, day: FIRST_DAY }] });
  assert.deepEqual(newest.map(({ id, list, place }) => [id, list, place]), [[1, 'tp', 1], [3, 'pro', 2], [2, 'pro', 1], [1, 'pro', 3]]);
});

test('players are ranked by points, with the name they have now', async () => {
  await run(KZ, 1, 800);
  await run(KZ, 1, 500, { teleports: 1 });
  await run(KZ, 2, 900);
  await run(BHOP, 2, 900);
  await run(BHOP, 3, 800);
  await run(KZ, 4, 950, { user: { id: 4, login: 'Aa' } });
  await run(KZ, 5, 960, { user: { id: 5, login: 'old-name' } });
  await run(KZ, 5, 970, { teleports: 3, user: { id: 5, login: 'ab' }, day: NEXT_DAY });
  const { players } = await records();
  assert.deepEqual(players.map(({ login, points, records: first, maps, runs }) => [login, points, first, maps, runs]), [
    // 10 + 90 for the first of four, and half of 10 + 30 for the first of two with teleports.
    ['person-1', 120, 2, 1, 2],
    // 10 + 60 for the second of four, and 10 for the last one.
    ['person-2', 80, 0, 2, 2],
    ['person-3', 40, 1, 1, 1],
    ['Aa', 40, 0, 1, 1],
    ['ab', 15, 0, 1, 2],
  ]);
});

test('with the same points and the same number of maps the name decides', async () => {
  await run(KZ, 2, 900);
  await run(KZ, 9, 800);
  await run(BHOP, 1, 900);
  await run(BHOP, 8, 800);
  assert.deepEqual((await records()).players.map(({ id, points }) => [id, points]), [[8, 40], [9, 40], [1, 10], [2, 10]]);
});

test('says where the points come from, the best ones first', async () => {
  await run(KZ, 1, 800);
  await run(KZ, 2, 900);
  await run(KZ, 1, 500, { teleports: 1 });
  await run(BHOP, 1, 700);
  const [first] = (await records()).players;
  assert.deepEqual(first?.from, [
    { map: KZ, list: 'pro', place: 1, points: 40, ticks: 800 },
    { map: BHOP, list: 'pro', place: 1, points: 10, ticks: 700 },
    { map: KZ, list: 'tp', place: 1, points: 5, ticks: 500 },
  ]);
  assert.equal(first?.points, 55);
});

test('people behind the first 100 of a board still count, and the lists end', async () => {
  for (let id = 1; id <= 105; id++) await run(BHOP, id, 1000 + id);
  await run(KZ, 105, 700);
  const { maps, players, newest } = await records();
  assert.equal(maps[1]?.lists.pro.count, 105);
  assert.equal(maps[1]?.lists.pro.best.length, 10);
  assert.equal(players.length, 100);
  const last = players.find(({ id }) => id === 105);
  // Place 105 of 105 in one map, alone in the other one.
  assert.deepEqual([last?.points, last?.records, last?.maps, last?.runs], [20, 1, 2, 2]);
  assert.deepEqual(players.slice(0, 3).map(({ points }) => points), [100, 80, 65]);
  assert.equal(newest.length, 20);
  assert.equal(newest[1]?.place, 105);
});

test('the newest go by the day, and in one map by when they were stored', async () => {
  await run(KZ, 1, 900, { issue: 50, day: NEXT_DAY });
  // An old issue that was edited brought this one later.
  await run(KZ, 2, 900, { issue: 3, day: NEXT_DAY });
  await run(BHOP, 3, 900, { issue: 40, day: NEXT_DAY });
  await run(BHOP, 4, 900, { issue: 60, order: 1 });
  assert.deepEqual((await records()).newest.map(({ id }) => id), [2, 1, 3, 4]);
});

test('a closed board and its runs are left out', async () => {
  await run(BHOP, 1, 900);
  const board = await folder.board(bhop);
  assert.ok(board);
  await folder.writeBoard({ ...board, isOpen: false });
  const { maps, players, newest } = await records();
  assert.deepEqual([maps.map(({ map }) => map), players, newest], [[KZ], [], []]);
});

test('a file that can not be read takes only its own map out', async () => {
  await run(KZ, 1, 900);
  const path = join(root, await run(BHOP, 2, 900));
  const text = await readFile(path, 'utf8');
  const names = async (): Promise<readonly string[]> => (await records()).maps.map(({ map }) => map);
  await writeFile(path, '{');
  assert.deepEqual(await names(), [KZ]);
  await writeFile(path, text);
  assert.deepEqual(await names(), [KZ, BHOP]);
  await rm(join(root, 'maps', `${BHOP}.json`));
  assert.deepEqual(await names(), [KZ]);
  await writeFile(join(root, folder.boardPath(kz)), 'x');
  assert.deepEqual(await names(), []);
});

test('a map for 64 ticks shows the runs at 64, as soon as the package knows such maps', async () => {
  await run(BHOP, 1, 900);
  await run(BHOP, 2, 450, { tickRate: 64 });
  const file = join(root, 'maps', `${BHOP}.json`);
  const text = (await readFile(file, 'utf8')).replace('"version": 1,', '"version": 1,\n  "tickRate": 64,');
  await writeFile(file, text);
  const found = (await records()).maps.find(({ map }) => map === BHOP);
  assert.deepEqual([found?.tickRate, found?.lists.pro.best.map(({ id }) => id)], readMap(text).ok ? [64, [2]] : [undefined, undefined]);
});

test('nothing is written when nothing changed', async () => {
  await run(KZ, 1, 900);
  assert.deepEqual(await writeRecords(root), ['records.json']);
  assert.deepEqual(await writeRecords(root), []);
  await run(KZ, 2, 800);
  assert.deepEqual(await writeRecords(root), ['records.json']);
});
