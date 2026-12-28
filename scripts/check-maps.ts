/** Says whether a pull request brings maps of its author and nothing else. Reads it out of git, and never opens a file by its name. */
import { appendFile } from 'node:fs/promises';
import { BOARD_LIMITS, BoardFolder, changeSummary, changeText, checkChange, readChangeEvent } from 'cs-movement-course/board';
import type { FileChange } from 'cs-movement-course/board';
import { REMOTE } from './lib/config.ts';
import { git } from './lib/git.ts';
import { ROOT, need, readLimited } from './lib/surroundings.ts';

const PLAIN = '100644';
/** With more files than this the answer is no anyway, so git is not asked about each. */
const LOOKED_AT = 100;
const RAW = /^:(?<before>\d{6}) (?<mode>\d{6}) [0-9a-f]+ (?<blob>[0-9a-f]+) (?<kind>[A-Z])$/;
const KINDS: Readonly<Record<string, FileChange['kind']>> = { A: 'added', M: 'changed' };

async function readChange(head: string, path: string, hasSize: boolean): Promise<FileChange> {
  const { mode = '', blob = '', kind = '' } = RAW.exec(head)?.groups ?? {};
  if (blob === '') throw new Error('git said something that is not understood here.');
  const size = hasSize && mode === PLAIN ? Number((await git(ROOT, ['cat-file', '-s', blob])).toString()) : 0;
  return { path, kind: KINDS[kind] ?? 'other', mode, size, read: () => git(ROOT, ['cat-file', 'blob', blob]) };
}

const { number, head, user } = readChangeEvent(await readLimited(need('GITHUB_EVENT_PATH'), BOARD_LIMITS.eventFile)).pull_request;
// Only the objects come here. Nothing of the pull request is ever a file in a folder.
await git(ROOT, ['fetch', '--quiet', '--no-tags', REMOTE, `refs/pull/${number}/head`]);
const newest = (await git(ROOT, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}'])).toString().trim();
if (newest !== head.sha) throw new Error('The pull request has a newer commit. The check for that one says more.');
const base = (await git(ROOT, ['merge-base', 'HEAD', newest])).toString().trim();
const raw = await git(ROOT, ['diff', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-ext-diff', base, newest]);
const words = raw.toString().split('\0').slice(0, -1);
const count = words.length / 2;
const changes: FileChange[] = [];
for (let at = 0; at < words.length; at += 2) changes.push(await readChange(words[at] ?? '', words[at + 1] ?? '', count <= LOOKED_AT));

const folder = new BoardFolder(ROOT);
const report = await checkChange(changes, await folder.boards(), user, await folder.owners());
console.log(changeText(report));
await appendFile(need('GITHUB_STEP_SUMMARY'), changeSummary(report));
if (!report.ok) process.exitCode = 1;
