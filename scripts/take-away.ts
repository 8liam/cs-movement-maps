/**
 * Takes a run off a board for good. Give it the path of the file: `node scripts/take-away.ts runs/<hash>/128/42.json`.
 * It only changes files here. Look at them, commit and push.
 */
import { BoardFolder, isListId, takeRunAway } from 'cs-movement-course/board';
import { ROOT } from './lib/surroundings.ts';

const FILE = /^runs\/(?<hash>[0-9a-f]{64})\/(?<list>[\w-]+)\/(?<person>[1-9]\d{0,14})\.json$/;
const { hash = '', list = '', person = '' } = FILE.exec(process.argv[2] ?? '')?.groups ?? {};
const paths = isListId(list) ? await takeRunAway(new BoardFolder(ROOT), hash, list, Number(person)) : null;
if (paths === null) {
  console.log('There is no such run. Give the path of its file from the root, like runs/<hash>/128/42.json.');
  process.exitCode = 1;
} else for (const path of paths) console.log(path);
