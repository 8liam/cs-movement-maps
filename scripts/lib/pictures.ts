/** Keeps the pictures of the maps: which are missing, and which file belongs to which map. */
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readBoardState } from 'cs-movement-course/board';
import { PICTURE, PICTURES_FILE, PICTURES_FOLDER, PICTURES_VERSION, PICTURE_STYLE } from './config.ts';
import { problemOfPicture } from './jpeg.ts';
import { writeMapList } from './map-list.ts';
import { isThere, readPictures } from './picture-list.ts';
import type { Picture } from './picture-list.ts';

/** A map with an open board, and the print that its picture should have. */
export interface Wanted {
  readonly map: string;
  readonly of: string;
}

function printOf(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

/** All maps with an open board. The name of a map is in the print, because it is written on the picture. */
export async function wantedPictures(root: string): Promise<readonly Wanted[]> {
  const { boards } = await readBoardState(root);
  const names = [...new Set(boards.filter(({ isOpen }) => isOpen).map(({ map }) => map))].toSorted();
  const wanted: Wanted[] = [];
  for (const map of names) {
    const text = await readFile(join(root, 'maps', `${map}.json`), 'utf8').catch(() => null);
    if (text !== null) wanted.push({ map, of: printOf(JSON.stringify([PICTURE_STYLE, map, text])) });
  }
  return wanted;
}

/** Those whose picture is missing or old. */
export async function missingPictures(root: string): Promise<readonly Wanted[]> {
  const pictures = new Map((await readPictures(root)).map((picture) => [picture.map, picture]));
  const missing: Wanted[] = [];
  for (const wanted of await wantedPictures(root)) {
    const picture = pictures.get(wanted.map);
    if (picture?.of !== wanted.of || !(await isThere(root, picture))) missing.push(wanted);
  }
  return missing;
}

/** The name of a drawn picture between the two jobs. It says nothing but which text it was drawn from. */
export function drawnName({ of }: Wanted): string {
  return `${of}.jpg`;
}

interface Taken {
  readonly bytes: Buffer | null;
  /** Why it was not taken. Null as well when there is none. */
  readonly problem: string | null;
}

async function takeDrawn(path: string): Promise<Taken> {
  const file = await lstat(path).catch(() => null);
  if (file === null) return { bytes: null, problem: null };
  if (!file.isFile()) return { bytes: null, problem: 'it is no file' };
  // Before all of it is read.
  if (file.size > PICTURE.bytes) return { bytes: null, problem: 'it is too large' };
  const bytes = await readFile(path);
  const problem = problemOfPicture(bytes);
  return { bytes: problem === null ? bytes : null, problem };
}

async function filesIn(folder: string): Promise<readonly string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => !entry.isDirectory()).map((entry) => join(entry.parentPath, entry.name));
}

export interface Stored {
  readonly paths: readonly string[];
  readonly notes: readonly string[];
}

/**
 * Takes the pictures that are wanted now out of the folder of the other job, and nothing else that is in there. A map
 * keeps its old picture until there is a new one. Pictures that no map has are deleted.
 */
export async function storePictures(root: string, drawn: string): Promise<Stored> {
  const before = await readPictures(root);
  const paths: string[] = [];
  const notes: string[] = [];
  const pictures: Picture[] = [];
  const missing = new Set((await missingPictures(root)).map(({ map }) => map));
  for (const wanted of await wantedPictures(root)) {
    const { map, of } = wanted;
    const old = before.find((picture) => picture.map === map);
    const { bytes, problem } = missing.has(map) ? await takeDrawn(join(drawn, drawnName(wanted))) : { bytes: null, problem: null };
    if (problem !== null) notes.push(`The picture of ${map} is not taken: ${problem}.`);
    if (bytes === null) {
      if (old !== undefined && (await isThere(root, old))) pictures.push(old);
      continue;
    }
    const file = `${PICTURES_FOLDER}/${map}-${printOf(bytes).slice(0, 8)}.jpg`;
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), bytes);
    pictures.push({ map, of, file });
    paths.push(file);
    notes.push(`The picture of ${map} is new.`);
  }
  const kept = new Set(pictures.map(({ file }) => join(root, file)));
  for (const path of await filesIn(join(root, PICTURES_FOLDER))) {
    if (kept.has(path)) continue;
    await rm(path);
    paths.push(path.slice(root.length + 1).replaceAll('\\', '/'));
  }
  const text = `${JSON.stringify({ version: PICTURES_VERSION, pictures }, null, 2)}\n`;
  const file = join(root, PICTURES_FILE);
  const written = await readFile(file, 'utf8').catch(() => null);
  if (written !== text && (written !== null || pictures.length > 0)) {
    await writeFile(file, text);
    paths.push(PICTURES_FILE);
  }
  return { paths: [...paths, ...(await writeMapList(root))], notes };
}
