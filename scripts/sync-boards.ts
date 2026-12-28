/**
 * Writes down whose the new folders of maps are, makes the boards that are missing, closes the old ones and
 * pushes. With `--here` it only makes the boards, and asks nobody.
 */
import { syncBoards, syncOwners } from 'cs-movement-course/board';
import { findAccount } from './lib/accounts.ts';
import { publish } from './lib/git.ts';
import { ROOT, need } from './lib/surroundings.ts';

const isHere = process.argv.includes('--here');

const change = async (): Promise<{ readonly paths: readonly string[]; readonly message: string }> => {
  const boards = await syncBoards(ROOT);
  const owners = isHere ? { paths: [], notes: [] } : await syncOwners(ROOT, findAccount);
  const paths = [...owners.paths, ...boards.paths];
  for (const line of [...owners.notes, ...boards.notes, ...paths]) console.log(line);
  return { paths, message: 'board: make the boards for the maps' };
};

const { paths } = isHere ? await change() : await publish(ROOT, need('GITHUB_TOKEN'), change);
console.log(`${paths.length} changed.`);
