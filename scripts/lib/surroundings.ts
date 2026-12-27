import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

/** The checkout of this repository on main that the script is in. */
export const ROOT = resolve(import.meta.dirname, '../..');

export function need(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`${name} is not set.`);
  return value;
}

export function needNumber(name: string): number {
  const value = need(name);
  if (!/^[1-9]\d{0,14}$/.test(value)) throw new Error(`${name} is not a number.`);
  return Number(value);
}

/** The day in UTC, as 2026-12-27. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Looks at the size before it reads. */
export async function readLimited(path: string, limit: number): Promise<string> {
  const { size } = await stat(path);
  if (size > limit) throw new Error(`A file has ${size} bytes, and ${limit} is the most.`);
  return readFile(path, 'utf8');
}
