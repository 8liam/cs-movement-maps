/**
 * Writes down whose the new folders of maps are, makes the boards that are missing, closes the old ones, lists
 * the maps and their records, and pushes. Fails after that when a person has to look at something. With `--here` it
 * only makes the boards and the lists, and asks nobody.
 */
import { syncBoards, syncOwners } from 'cs-movement-course/board';
import { findAccount } from './lib/accounts.ts';
import { publish } from './lib/git.ts';
import type { Change } from './lib/git.ts';
import { writeMapList } from './lib/map-list.ts';
import { writeRecords } from './lib/records.ts';
import { ROOT, need } from './lib/surroundings.ts';

interface Done extends Change {
  readonly notes: readonly string[];
  readonly problems: readonly string[];
}

const isHere = process.argv.includes('--here');

const change = async (): Promise<Done> => {
  // The accounts first: they say whether a board may go from one folder to another.
  const owners = isHere ? { paths: [], notes: [] } : await syncOwners(ROOT, findAccount);
  const boards = await syncBoards(ROOT);
  return {
    paths: [...owners.paths, ...boards.paths, ...(await writeMapList(ROOT)), ...(await writeRecords(ROOT))],
    notes: [...owners.notes, ...boards.notes],
    problems: boards.problems,
    message: 'board: make the boards for the maps',
  };
};

const { paths, notes, problems } = isHere ? await change() : await publish(ROOT, need('GITHUB_TOKEN'), change);
for (const line of [...notes, ...paths]) console.log(line);
console.log(`${paths.length} changed.`);
if (problems.length > 0) {
  console.log(`\nSomebody has to look at this:\n${problems.join('\n')}`);
  process.exitCode = 1;
}
