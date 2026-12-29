/** Says whether a pull request brings maps of its author and nothing else. Reads it out of git, and never opens a file by its name. */
import { appendFile } from 'node:fs/promises';
import { BOARD_LIMITS, changeSummary, changeText, checkChange, readBoardState, readChangeEvent } from 'cs-movement-course/board';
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

/** The files as they are after the merge. This makes objects in git, and touches no folder. */
async function mergeWithMain(commit: string): Promise<string> {
  try {
    return (await git(ROOT, ['merge-tree', '--write-tree', '--no-messages', 'HEAD', commit])).toString().trim();
  } catch (error) {
    // Git ends with 1 for a conflict, and with something else when it could not try.
    if (error instanceof Error && 'code' in error && error.code === 1) throw new Error('This changes the same lines as something that is on main by now. Take over the newest main first.', { cause: error });
    throw error;
  }
}

const { number, head, user } = readChangeEvent(await readLimited(need('GITHUB_EVENT_PATH'), BOARD_LIMITS.eventFile)).pull_request;
// Only the objects come here. Nothing of the pull request is ever a file in a folder.
await git(ROOT, ['fetch', '--quiet', '--no-tags', REMOTE, `refs/pull/${number}/head`]);
const newest = (await git(ROOT, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}'])).toString().trim();
if (newest !== head.sha) throw new Error('The pull request has a newer commit. The check for that one says more.');
// What main would be after the merge, and not what the sender has: main may have changed the same map since.
const merged = await mergeWithMain(newest);
const raw = await git(ROOT, ['diff', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-ext-diff', 'HEAD', merged]);
const words = raw.toString().split('\0').slice(0, -1);
const count = words.length / 2;
const changes: FileChange[] = [];
for (let at = 0; at < words.length; at += 2) changes.push(await readChange(words[at] ?? '', words[at + 1] ?? '', count <= LOOKED_AT));

const report = await checkChange(changes, user, await readBoardState(ROOT));
console.log(changeText(report));
await appendFile(need('GITHUB_STEP_SUMMARY'), changeSummary(report));
if (!report.ok) process.exitCode = 1;
