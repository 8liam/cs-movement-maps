import { execFile } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { BOARD_BRANCH } from 'cs-movement-course/board';
import { COMMITTER, GIT_OUTPUT, PUSH_TRIES, PUSH_WAIT, REMOTE } from './config.ts';

const run = promisify(execFile);

/** Starts git without a shell, so that nothing in an argument is ever more than an argument. */
export async function git(folder: string, args: readonly string[], env: NodeJS.ProcessEnv = {}): Promise<Buffer> {
  const { stdout } = await run('git', ['-C', folder, ...args], { encoding: 'buffer', maxBuffer: GIT_OUTPUT, env: { ...process.env, ...env } });
  return stdout;
}

/** Gives git the token for one command. It is not in the arguments, where other programs could read it, nor on the disk. */
function withToken(token: string): NodeJS.ProcessEnv {
  const site = process.env['GITHUB_SERVER_URL'] ?? 'https://github.com';
  return {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: `http.${site}/.extraheader`,
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
    GIT_TERMINAL_PROMPT: '0',
  };
}

export interface Change {
  /** What was written, from the root of the repository. With nothing in it there is no commit. */
  readonly paths: readonly string[];
  readonly message: string;
}

/**
 * Gets the newest main, lets `change` write on it, commits and pushes. When somebody else pushed in between,
 * all of it is done again on what is there then.
 */
export async function publish<Done extends Change>(root: string, token: string, change: () => Promise<Done>): Promise<Done> {
  const env = withToken(token);
  for (let attempt = 1; ; attempt++) {
    await git(root, ['fetch', '--quiet', '--depth=1', REMOTE, BOARD_BRANCH], env);
    await git(root, ['reset', '--quiet', '--hard', 'FETCH_HEAD']);
    const done = await change();
    if (done.paths.length === 0) return done;
    await git(root, ['add', '--', ...done.paths]);
    await git(root, ['-c', `user.name=${COMMITTER.name}`, '-c', `user.email=${COMMITTER.email}`, 'commit', '--quiet', '--message', done.message]);
    try {
      await git(root, ['push', '--quiet', REMOTE, `HEAD:refs/heads/${BOARD_BRANCH}`], env);
      return done;
    } catch (error) {
      if (attempt === PUSH_TRIES) throw error;
      console.log('The push did not work. Trying again on the newest main.');
      await wait(PUSH_WAIT * attempt);
    }
  }
}
