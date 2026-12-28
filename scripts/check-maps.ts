/** Says whether a pull request brings maps of its author and nothing else. Reads it out of git, and never opens a file by its name. */
import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BOARD_LIMITS, BoardFolder, changeSummary, changeText, checkChange, readChangeAuthor } from 'cs-movement-course/board';
import type { FileChange } from 'cs-movement-course/board';
import { git } from './lib/git.ts';
import { ROOT, need, readLimited } from './lib/surroundings.ts';

const CHANGE = resolve(ROOT, '../change');
const PLAIN = '100644';
/** With more files than this the answer is no anyway, so git is not asked about each. */
const LOOKED_AT = 100;
const RAW = /^:(?<before>\d{6}) (?<mode>\d{6}) [0-9a-f]+ (?<blob>[0-9a-f]+) (?<kind>[A-Z])$/;
const KINDS: Readonly<Record<string, FileChange['kind']>> = { A: 'added', M: 'changed' };

async function readChange(head: string, path: string, hasSize: boolean): Promise<FileChange> {
  const { mode = '', blob = '', kind = '' } = RAW.exec(head)?.groups ?? {};
  if (blob === '') throw new Error('git said something that is not understood here.');
  const size = hasSize && mode === PLAIN ? Number((await git(CHANGE, ['cat-file', '-s', blob])).toString()) : 0;
  return { path, kind: KINDS[kind] ?? 'other', mode, size, read: () => git(CHANGE, ['cat-file', 'blob', blob]) };
}

const parents = (await git(CHANGE, ['rev-list', '--parents', '--max-count=1', 'HEAD'])).toString().trim().split(' ').length - 1;
if (parents !== 2) throw new Error('This is not a pull request that was merged for a try.');
const raw = await git(CHANGE, ['diff', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-ext-diff', 'HEAD^1', 'HEAD']);
const words = raw.toString().split('\0').slice(0, -1);
const count = words.length / 2;
const changes: FileChange[] = [];
for (let at = 0; at < words.length; at += 2) changes.push(await readChange(words[at] ?? '', words[at + 1] ?? '', count <= LOOKED_AT));

const author = readChangeAuthor(await readLimited(need('GITHUB_EVENT_PATH'), BOARD_LIMITS.eventFile));
const report = await checkChange(changes, await new BoardFolder(ROOT).boards(), author);
console.log(changeText(report));
await appendFile(need('GITHUB_STEP_SUMMARY'), changeSummary(report));
if (!report.ok) process.exitCode = 1;
