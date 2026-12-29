/** Reads pictures.json, which says which picture belongs to which text of a map. */
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PICTURES_FILE, PICTURES_FOLDER, PICTURES_VERSION } from './config.ts';

export interface Picture {
  readonly map: string;
  /** Print of the map and of the way it was drawn. With another one the picture is old. */
  readonly of: string;
  /** From the root of the repository. */
  readonly file: string;
}

function isPicture(value: unknown): value is Picture {
  if (typeof value !== 'object' || value === null || !('map' in value) || !('of' in value) || !('file' in value)) return false;
  const { map, of, file } = value;
  if (typeof map !== 'string' || typeof of !== 'string' || typeof file !== 'string') return false;
  const start = `${PICTURES_FOLDER}/${map}-`;
  return /^[a-z0-9_-]+\/[a-z0-9-]+$/.test(map) && file.startsWith(start) && /^[0-9a-f]{8}\.jpg$/.test(file.slice(start.length));
}

/** What `pictures.json` says. A file that is missing or broken says nothing, and then all pictures are drawn again. */
export async function readPictures(root: string): Promise<readonly Picture[]> {
  try {
    const content: unknown = JSON.parse(await readFile(join(root, PICTURES_FILE), 'utf8'));
    if (typeof content !== 'object' || content === null || !('version' in content) || content.version !== PICTURES_VERSION) return [];
    return 'pictures' in content && Array.isArray(content.pictures) ? content.pictures.filter(isPicture) : [];
  } catch {
    return [];
  }
}

export function isThere(root: string, { file }: Picture): Promise<boolean> {
  return lstat(join(root, file)).then((found) => found.isFile(), () => false);
}
