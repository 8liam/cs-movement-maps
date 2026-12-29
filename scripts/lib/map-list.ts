/** Keeps maps.json, the list of the maps with an open board. A site reads it to show them, because GitHub lists no folders. */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readMap } from 'cs-movement-course';
import { readBoardState } from 'cs-movement-course/board';
import { LIST_FILE, LIST_VERSION } from './config.ts';
import { isThere, readPictures } from './picture-list.ts';

/** Returns the path of the list when it changed. A map that can not be read is left out: "Boards" says what is wrong with it. */
export async function writeMapList(root: string): Promise<readonly string[]> {
  const { boards } = await readBoardState(root);
  const names = [...new Set(boards.filter(({ isOpen }) => isOpen).map(({ map }) => map))].toSorted();
  const pictures = new Map((await readPictures(root)).map((picture) => [picture.map, picture]));
  const maps: { readonly map: string; readonly title: string; readonly mode: string; readonly picture?: string }[] = [];
  for (const map of names) {
    const reading = readMap(await readFile(join(root, 'maps', `${map}.json`), 'utf8').catch(() => ''));
    if (!reading.ok) continue;
    const picture = pictures.get(map);
    const hasPicture = picture !== undefined && (await isThere(root, picture));
    maps.push({ map, title: reading.map.title, mode: reading.map.mode, ...(hasPicture && { picture: picture.file }) });
  }
  const file = join(root, LIST_FILE);
  const text = `${JSON.stringify({ version: LIST_VERSION, maps }, null, 2)}\n`;
  if ((await readFile(file, 'utf8').catch(() => null)) === text) return [];
  await writeFile(file, text);
  return [LIST_FILE];
}
