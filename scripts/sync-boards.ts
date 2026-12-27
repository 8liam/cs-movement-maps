/** Makes the boards that are missing, closes the old ones and pushes. With `--here` it only writes the files. */
import { syncBoards } from 'cs-movement-course/board';
import { publish } from './lib/git.ts';
import { ROOT, need } from './lib/surroundings.ts';

const change = async (): Promise<{ readonly paths: readonly string[]; readonly message: string }> => {
  const { paths, notes } = await syncBoards(ROOT);
  for (const line of [...notes, ...paths]) console.log(line);
  return { paths, message: 'board: make the boards for the maps' };
};

const { paths } = process.argv.includes('--here') ? await change() : await publish(ROOT, need('GITHUB_TOKEN'), change);
console.log(`${paths.length} changed.`);
