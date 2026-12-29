/**
 * Stores the pictures that the other job drew, deletes those that no map has, writes both into the lists, and pushes.
 * That job opened maps of strangers in a browser, so everything it left is checked before it is taken.
 */
import { join } from 'node:path';
import { DRAWN_FOLDER } from './lib/config.ts';
import { publish } from './lib/git.ts';
import { storePictures } from './lib/pictures.ts';
import { ROOT, need } from './lib/surroundings.ts';

const drawn = join(need('RUNNER_TEMP'), DRAWN_FOLDER);
const { paths, notes } = await publish(ROOT, need('GITHUB_TOKEN'), async () => ({
  ...(await storePictures(ROOT, drawn)),
  message: 'picture: draw the maps that are new or changed',
}));
for (const line of [...notes, ...paths]) console.log(line);
console.log(`${paths.length} changed.`);
