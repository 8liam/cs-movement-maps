/**
 * Draws the pictures that are missing or old, for the other job to store. It opens maps of strangers in a browser,
 * so the job that runs it may only read. A map that can not be drawn is left out, and does not stop the others.
 */
import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DRAWN_FOLDER, DRAW_TIMEOUT, PICTURE_TOOL } from './lib/config.ts';
import { drawnName, missingPictures } from './lib/pictures.ts';
import { ROOT, need } from './lib/surroundings.ts';

/** Starts the tool without a shell. The names are of maps with a board: lower case letters, digits, hyphens and one slash. */
function draw(folder: string, names: readonly string[]): Promise<void> {
  return new Promise((settle, reject) => {
    const tool = spawn(process.execPath, [join(ROOT, PICTURE_TOOL), join(ROOT, 'maps'), folder, ...names], { stdio: 'inherit', timeout: DRAW_TIMEOUT });
    tool.on('error', reject);
    // How it ended does not matter: what is in the folder counts.
    tool.on('close', () => settle());
  });
}

const drawn = join(need('RUNNER_TEMP'), DRAWN_FOLDER);
await mkdir(drawn, { recursive: true });
const missing = await missingPictures(ROOT);
const hasTool = await access(join(ROOT, PICTURE_TOOL)).then(() => true, () => false);
if (!hasTool) console.log('This version of cs-movement-course can not draw pictures yet.');
else if (missing.length === 0) console.log('All maps have a picture.');
else {
  const folder = await mkdtemp(join(tmpdir(), 'pictures-'));
  await draw(folder, missing.map(({ map }) => map));
  for (const wanted of missing) {
    const isDrawn = await copyFile(join(folder, `${wanted.map}.jpg`), join(drawn, drawnName(wanted))).then(() => true, () => false);
    if (!isDrawn) console.log(`::warning::There is no picture of ${wanted.map}. The next run tries again.`);
  }
}
