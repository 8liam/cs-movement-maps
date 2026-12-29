/**
 * Runs the scripts the way the workflows do: on the file of an event, in a clone, with a repository to push to
 * and something that answers in the place of GitHub. Needs the package in node_modules, see the README.
 */
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { LiveRun, PHYSICS_VERSION, RULES_VERSION, buildRoom, encodeReplay, mapHash, readMap, roomOf } from 'cs-movement-course';
import type { Replay } from 'cs-movement-course';
import { REFUSALS } from 'cs-movement-course/board';

const ROOT = resolve(import.meta.dirname, '..');
const PACKAGE = join(ROOT, 'node_modules', 'cs-movement-course');
const MAP = '8liam/first-hops';
const OWNER = { id: 64935867, login: '8Liam' };
const STRANGER = { id: 9, login: 'Some-One' };
const COPIED = ['.gitignore', '.gitattributes', '.github', 'maps', 'boards', 'owners', 'scripts', 'package.json', 'README.md'];

let base: string;
let remote: string;
let server: Server;
let api: string;
let changes = 0;
const asked: { readonly path: string; readonly body: Record<string, unknown> }[] = [];

function git(folder: string, ...args: readonly string[]): string {
  return execFileSync('git', ['-C', folder, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { encoding: 'utf8' });
}

/** A place like that of a job: the checkout in `board`, with the package linked into it. */
async function makeJob(name: string, how: readonly string[] = ['--depth=1']): Promise<string> {
  const job = await mkdtemp(join(base, `${name}-`));
  git(job, 'clone', '--quiet', ...how, `file://${remote}`, 'board');
  await mkdir(join(job, 'board', 'node_modules'));
  await symlink(PACKAGE, join(job, 'board', 'node_modules', 'cs-movement-course'));
  await mkdir(join(job, 'temp'));
  return job;
}

interface Ended {
  readonly code: number;
  readonly output: string;
}

function runScript(job: string, name: string, env: NodeJS.ProcessEnv = {}): Promise<Ended> {
  return new Promise((settle) => {
    const all = {
      PATH: process.env['PATH'],
      HOME: job,
      RUNNER_TEMP: join(job, 'temp'),
      GITHUB_API_URL: api,
      GITHUB_REPOSITORY: 'someone/maps',
      GITHUB_STEP_SUMMARY: join(job, 'temp', 'summary.md'),
      ...env,
    };
    execFile(process.execPath, [join(job, 'board', 'scripts', name)], { cwd: job, env: all }, (error, stdout, stderr) => {
      settle({ code: error === null ? 0 : typeof error.code === 'number' ? error.code : 1, output: stdout + stderr });
    });
  });
}

/** Holds W, and Space from the edge of the first floor on. */
async function play(wait: number, tickRate: 64 | 128 = 128): Promise<string> {
  const reading = readMap(await readFile(join(ROOT, 'maps', `${MAP}.json`), 'utf8'));
  assert.ok(reading.ok);
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [buildRoom(roomOf(MAP, reading.map))] },
    hands: { sensitivity: 1, tickRate },
    hashOf: mapHash,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  for (let tick = 0; tick < 4000 && replays.length === 0; tick++) {
    const { input, origin } = live.sandbox.player;
    input.forward = tick >= wait;
    input.jump = origin.z < -120;
    live.tick();
  }
  const [replay] = replays;
  assert.ok(replay);
  return encodeReplay(replay);
}

function formText(map: string, run: string): string {
  return `### Map\n\n${map}\n\n### Run\n\n\`\`\`text\n${run}\n\`\`\``;
}

async function judge(issue: number, person: number, body: string): Promise<{ readonly job: string; readonly output: string }> {
  const job = await makeJob('judge');
  const event = join(job, 'temp', 'event.json');
  await writeFile(event, JSON.stringify({ action: 'opened', issue: { number: issue, title: '$(id) `id` ${{ github.token }}', body, user: { id: person, login: `person-${person}` } }, repository: {} }));
  const { code, output } = await runScript(job, 'judge-run.ts', { GITHUB_EVENT_PATH: event });
  assert.equal(code, 0, output);
  return { job, output };
}

async function store(issue: number, person: number, from: string | null, env: NodeJS.ProcessEnv = {}): Promise<Ended> {
  const job = await makeJob('store');
  await mkdir(join(job, 'temp', 'result'));
  if (from !== null) await cp(join(from, 'temp', 'result.json'), join(job, 'temp', 'result', 'result.json'));
  return runScript(job, 'store-run.ts', { GITHUB_TOKEN: 'a-token', ISSUE: `${issue}`, PERSON: `${person}`, ...env });
}

function filesOnMain(): readonly string[] {
  return git(remote, 'ls-tree', '-r', '--name-only', 'main').trim().split('\n');
}

function lastAnswer(): string {
  const comment = asked.findLast(({ path }) => path.endsWith('/comments'));
  return String(comment?.body['body']);
}

/** Puts a change where GitHub keeps a pull request, and checks it with what is on main. */
async function check(change: (folder: string) => Promise<void>, user = OWNER, isLate = false): Promise<Ended & { readonly summary: string }> {
  const job = await makeJob('maps', []);
  const folder = join(base, `theirs-${++changes}`);
  git(base, 'clone', '--quiet', `file://${remote}`, folder);
  await change(folder);
  git(folder, 'add', '--all');
  git(folder, 'commit', '--quiet', '--message', 'theirs');
  const sha = git(folder, 'rev-parse', 'HEAD').trim();
  if (isLate) git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'one more');
  git(folder, 'push', '--quiet', 'origin', `HEAD:refs/pull/${changes}/head`);
  const event = join(job, 'temp', 'event.json');
  await writeFile(event, JSON.stringify({ action: 'opened', number: changes, pull_request: { number: changes, title: '$(id)', user, head: { sha, ref: '$(id)' } }, sender: { id: 1, login: 'pusher' } }));
  const ended = await runScript(job, 'check-maps.ts', { GITHUB_EVENT_PATH: event });
  assert.equal(git(join(job, 'board'), 'status', '--porcelain'), '', 'The check left something in the folder.');
  return { ...ended, summary: await readFile(join(job, 'temp', 'summary.md'), 'utf8').catch(() => '') };
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'maps-test-'));
  const first = join(base, 'first');
  for (const name of COPIED) await cp(join(ROOT, name), join(first, name), { recursive: true });
  git(base, 'init', '--quiet', '-b', 'main', 'first');
  git(first, 'add', '--all');
  git(first, 'commit', '--quiet', '--message', 'start');
  remote = join(base, 'remote.git');
  git(base, 'clone', '--quiet', '--bare', first, remote);
  server = createServer((request, response) => {
    let text = '';
    request.on('data', (chunk: Buffer) => (text += chunk.toString()));
    request.on('end', () => {
      assert.equal(request.headers.authorization, 'Bearer a-token');
      if (request.method === 'GET') {
        const id = request.url === '/users/some-one' ? STRANGER.id : null;
        response.writeHead(id === null ? 404 : 200).end(JSON.stringify({ id, login: 'Some-One' }));
        return;
      }
      const body: Record<string, unknown> = JSON.parse(text);
      asked.push({ path: request.url ?? '', body });
      response.writeHead(200).end('{}');
    });
  });
  await new Promise<void>((settle) => server.listen(0, '127.0.0.1', settle));
  const address = server.address();
  assert.ok(typeof address === 'object' && address !== null);
  api = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  server.close();
  await rm(base, { recursive: true, force: true });
});

test('a good run gets onto the board, and the issue is answered and closed', async () => {
  const { job } = await judge(12, 501, formText(MAP, await play(0)));
  const { code, output } = await store(12, 501, job);
  assert.equal(code, 0, output);
  const [board = ''] = filesOnMain().filter((name) => name.startsWith('boards/') && git(remote, 'show', `main:${name}`).includes(`"map": "${MAP}"`));
  const text = git(remote, 'show', `main:${board}`);
  const content: unknown = JSON.parse(text);
  assert.partialDeepStrictEqual(content, { lists: { 128: { count: 1, runs: [{ user: { id: 501, login: 'person-501' }, ticks: 796, issue: 12 }] } } });
  assert.ok(filesOnMain().includes('people/501.json'));
  assert.ok(filesOnMain().some((name) => /^runs\/[0-9a-f]{64}\/128\/501\.json$/.test(name)));
  assert.match(git(remote, 'log', '-1', '--format=%an|%s', 'main'), /^github-actions\[bot\]\|board\(8liam\/first-hops\): add the run of issue 12\n$/);
  assert.deepEqual(asked.map(({ path }) => path), ['/repos/someone/maps/issues/12/comments', '/repos/someone/maps/issues/12']);
  assert.match(lastAnswer(), /^This run is on the board/);
  assert.deepEqual(asked.at(-1)?.body, { state: 'closed', state_reason: 'completed' });
});

test('two runs that were judged at the same time are both kept', async () => {
  const [one, two] = [await judge(13, 502, formText(MAP, await play(3))), await judge(14, 503, formText(MAP, await play(7)))];
  const ended = await Promise.all([store(13, 502, one.job), store(14, 503, two.job)]);
  assert.deepEqual(ended.map(({ code }) => code), [0, 0], ended.map(({ output }) => output).join('\n'));
  const names = filesOnMain();
  for (const person of [501, 502, 503]) assert.ok(names.includes(`people/${person}.json`), `${person} is gone`);
  const boards = names.filter((name) => name.startsWith('boards/')).map((name) => git(remote, 'show', `main:${name}`));
  assert.ok(boards.some((text) => [501, 502, 503].every((person) => text.includes(`"id": ${person}`))));
});

test('a push that comes second is tried again', async () => {
  const { job } = await judge(15, 504, formText(MAP, await play(9)));
  // Refuses the first push, as GitHub does when somebody else was faster.
  const hook = join(remote, 'hooks', 'pre-receive');
  await writeFile(hook, `#!/bin/sh\nif [ ! -f "${base}/pushed" ]; then touch "${base}/pushed"; exit 1; fi\n`, { mode: 0o755 });
  const { code, output } = await store(15, 504, job);
  await rm(hook);
  assert.equal(code, 0, output);
  assert.match(output, /Trying again/);
  assert.ok(filesOnMain().includes('people/504.json'));
});

interface SomeRecords {
  readonly maps: readonly { readonly map: string; readonly lists: { readonly pro: { readonly count: number; readonly best: readonly { readonly id: number }[] } } }[];
}

/** By their numbers: 502 and 503 are as fast and came at the same moment, so either of them can be first. */
function peopleInRecords(): readonly number[] {
  const { maps } = JSON.parse(git(remote, 'show', 'main:records.json')) as SomeRecords;
  return maps.find(({ map }) => map === MAP)?.lists.pro.best.map(({ id }) => id).toSorted((a, b) => a - b) ?? [];
}

test('a stored run is in the records, in the same commit', async () => {
  assert.deepEqual(peopleInRecords(), [501, 502, 503, 504]);
  assert.ok(git(remote, 'show', '--name-only', '--format=', 'main').includes('records.json'));
});

test('records that can not be written do not lose a run', async () => {
  const breaker = join(base, 'breaker');
  git(base, 'clone', '--quiet', remote, 'breaker');
  await rm(join(breaker, 'records.json'));
  await mkdir(join(breaker, 'records.json'));
  await writeFile(join(breaker, 'records.json', 'x'), '');
  git(breaker, 'add', '--all');
  git(breaker, 'commit', '--quiet', '--message', 'a folder in the way');
  git(breaker, 'push', '--quiet', 'origin', 'main');
  const { job } = await judge(19, 508, formText(MAP, await play(13)));
  const { code, output } = await store(19, 508, job);
  assert.equal(code, 0, output);
  assert.match(output, /The records could not be written/);
  assert.match(lastAnswer(), /^This run is on the board/);
  assert.ok(filesOnMain().includes('people/508.json'));

  git(breaker, 'pull', '--quiet');
  git(breaker, 'rm', '--quiet', '-r', 'records.json');
  git(breaker, 'commit', '--quiet', '--message', 'nothing in the way');
  git(breaker, 'push', '--quiet', 'origin', 'main');
  const synced = await runScript(await makeJob('sync'), 'sync-boards.ts', { GITHUB_TOKEN: 'a-token' });
  assert.equal(synced.code, 0, synced.output);
  assert.deepEqual(peopleInRecords(), [501, 502, 503, 504, 508]);
});

test('text from a stranger does nothing and is never repeated', async () => {
  const mark = join(base, 'made-by-a-stranger');
  const run = await play(1);
  const bodies: readonly (readonly [keyof typeof REFUSALS, string])[] = [
    ['no-map', formText(`$(touch ${mark})`, run)],
    ['no-map', formText(`x; touch ${mark} #`, run)],
    ['no-map', formText(`../../${MAP}`, run)],
    ['no-map', formText('first-hops', run)],
    ['no-map', formText('__proto__', run)],
    ['no-map', formText('${{ secrets.GITHUB_TOKEN }}', run)],
    ['no-form', formText(MAP, `\`touch ${mark}\``)],
    ['no-form', '@someone <img src=x onerror=alert(1)> [x](http://example.invalid)\n::add-mask::a\u001b[2J\0'],
    ['no-form', 'x'.repeat(65_536)],
    ['broken', formText(MAP, 'x'.repeat(60_000))],
    ['broken', formText(MAP, `${run.slice(0, 50)}${run[50] === 'A' ? 'B' : 'A'}${run.slice(51)}`)],
    ['other-map', formText('8liam/crate-steps', run)],
    ['same-run', formText(MAP, await play(0))],
  ];
  const head = git(remote, 'rev-parse', 'main');
  for (const [index, [reason, body]] of bodies.entries()) {
    const { job, output } = await judge(100 + index, 700, body);
    assert.equal(output, `Turned away: ${reason}.\n`);
    const stored = await store(100 + index, 700, job);
    assert.equal(stored.code, 0, stored.output);
    assert.equal(stored.output, `Turned away: ${reason}.\n`);
    assert.ok(lastAnswer().startsWith(`${REFUSALS[reason]}\n\n`));
    assert.deepEqual(asked.at(-1)?.body, { state: 'closed', state_reason: 'not_planned' });
  }
  assert.equal(git(remote, 'rev-parse', 'main'), head);
  assert.ok(!(await readdir(base)).includes('made-by-a-stranger'));
});

test('without a result, or with one for somebody else, the issue stays open', async () => {
  const { job } = await judge(16, 505, formText(MAP, await play(11)));
  await writeFile(join(job, 'temp', 'bad.json'), '{');
  const count = asked.length;
  for (const [issue, person, from] of [[16, 505, null], [17, 505, job], [16, 506, job]] as const) {
    const { code } = await store(issue, person, from);
    assert.equal(code, 1);
    assert.ok(lastAnswer().startsWith(REFUSALS.failed));
  }
  assert.equal(asked.length, count + 3);
  assert.ok(!filesOnMain().includes('people/505.json'));
});

test('a pull request is only good when it brings maps', async () => {
  const good = await readFile(join(ROOT, 'maps', '8liam', 'crate-steps.json'), 'utf8');
  const other = good.replace('"yaw": 0', '"yaw": 1');
  const fine = await check((folder) => writeFile(join(folder, 'maps', '8liam', 'new-one.json'), other));
  assert.equal(fine.code, 0, fine.output);
  assert.match(fine.summary, /ok {2}maps\/8liam\/new-one\.json/);

  // Somebody else may use a name that is there already, in a folder of their own.
  const theirs = await check(async (folder) => {
    await mkdir(join(folder, 'maps', 'some-one'));
    await writeFile(join(folder, 'maps', 'some-one', 'crate-steps.json'), other);
  }, STRANGER);
  assert.equal(theirs.code, 0, theirs.output);
  const others: readonly (readonly [RegExp, typeof OWNER])[] = [
    [/folder of somebody else.*maps\/some-one\//, STRANGER],
    [/belongs to another account/, { id: 9, login: '8liam' }],
    [/Your maps are in maps\/8liam\//, { id: OWNER.id, login: 'new-name' }],
    [/can not be the name of a folder/, { id: 9, login: 'some-app[bot]' }],
    [/can not be the name of a folder/, { id: 9, login: '$(touch x)' }],
  ];
  for (const [said, user] of others) {
    const { code, output } = await check((folder) => writeFile(join(folder, 'maps', '8liam', 'crate-steps.json'), other), user);
    assert.equal(code, 1, output);
    assert.match(output, said);
  }

  const bad: readonly (readonly [RegExp, (folder: string) => Promise<void>])[] = [
    [/scripts\/judge-run\.ts\n.*Only your own maps/, (folder) => writeFile(join(folder, 'scripts', 'judge-run.ts'), 'process.exit(0)')],
    [/takes a map away/, (folder) => rm(join(folder, 'maps', '8liam', 'long-bend.json'))],
    [/not a plain file/, (folder) => symlink('/etc/passwd', join(folder, 'maps', '8liam', 'link.json'))],
    [/\.github\/workflows\/maps\.yml\n.*Only your own maps/, (folder) => writeFile(join(folder, '.github', 'workflows', 'maps.yml'), 'on: push')],
    [/the same map as 8liam\/crate-steps/, (folder) => writeFile(join(folder, 'maps', '8liam', 'copy.json'), good)],
    [/JSON/, (folder) => writeFile(join(folder, 'maps', '8liam', 'new-one.json'), 'x')],
    [/\\u000a: :error: :\$\(touch x\)\.json/, (folder) => writeFile(join(folder, 'maps', '8liam', '\n::error::$(touch x).json'), good)],
  ];
  for (const [said, change] of bad) {
    const { code, output, summary } = await check(change);
    assert.equal(code, 1, output);
    assert.match(output, said);
    assert.doesNotMatch(output, /^::/m);
    assert.match(summary, /^<pre>\n[^<>]*<\/pre>\n$/);
  }
});

test('a pull request that got a new commit in the meantime is not judged by the old one', async () => {
  const { code, output } = await check((folder) => writeFile(join(folder, 'maps', '8liam', 'new-one.json'), 'x'), OWNER, true);
  assert.equal(code, 1);
  assert.match(output, /has a newer commit/);
});

test('a pull request from an older main is judged by what the merge gives', async () => {
  const mapper = join(base, 'newer-main');
  git(base, 'clone', '--quiet', remote, 'newer-main');
  const inMaps = (folder: string): string => join(folder, 'maps', '8liam', 'crate-steps.json');
  const edit = async (folder: string, from: string, to: string): Promise<void> => {
    const text = await readFile(inMaps(folder), 'utf8');
    assert.ok(text.includes(from));
    await writeFile(inMaps(folder), text.replace(from, to));
  };
  const turnMain = async (from: number, to: number): Promise<void> => {
    git(mapper, 'pull', '--quiet');
    await edit(mapper, `"yaw": ${from}`, `"yaw": ${to}`);
    git(mapper, 'commit', '--quiet', '--all', '--message', 'turn the start');
    git(mapper, 'push', '--quiet', 'origin', 'main');
    const { code, output } = await runScript(await makeJob('sync'), 'sync-boards.ts', { GITHUB_TOKEN: 'a-token' });
    assert.equal(code, 0, output);
  };
  const older = git(mapper, 'rev-parse', 'HEAD').trim();
  await turnMain(0, 1);
  // Only the title is another one, although the file of the sender still has the old start.
  const fine = await check(async (folder) => {
    git(folder, 'reset', '--quiet', '--hard', older);
    await edit(folder, '"title": "Crate steps"', '"title": "Crate stairs"');
  });
  assert.equal(fine.code, 0, fine.output);
  assert.match(fine.output, /its version and its board stay/);
  const clash = await check(async (folder) => {
    git(folder, 'reset', '--quiet', '--hard', older);
    await edit(folder, '"yaw": 0', '"yaw": 2');
  });
  assert.equal(clash.code, 1);
  assert.match(clash.output, /same lines as something that is on main/);
  await turnMain(1, 0);
});

test('a map that changed is the next version, and only an old board with runs stays', async () => {
  const mapper = join(base, 'mapper');
  git(base, 'clone', '--quiet', remote, 'mapper');
  const file = join(mapper, 'maps', `${MAP}.json`);
  const move = async (from: number, to: number): Promise<void> => {
    git(mapper, 'pull', '--quiet');
    await writeFile(file, (await readFile(file, 'utf8')).replace(`"min": [${from}, -16, -344]`, `"min": [${to}, -16, -344]`));
    git(mapper, 'commit', '--quiet', '--all', '--message', 'move a hop');
    git(mapper, 'push', '--quiet', 'origin', 'main');
    const { code, output } = await runScript(await makeJob('sync'), 'sync-boards.ts', { GITHUB_TOKEN: 'a-token' });
    assert.equal(code, 0, output);
  };
  // Nobody has a run on the second version, so only the first and the third have a board in the end.
  await move(-64, -65);
  await move(-65, -66);
  const boards = filesOnMain().filter((name) => name.startsWith('boards/')).map((name) => git(remote, 'show', `main:${name}`)).filter((text) => text.includes(`"map": "${MAP}"`) && text.includes(`"physics": "${PHYSICS_VERSION}"`) && text.includes(`"rules": ${RULES_VERSION},`));
  assert.deepEqual(boards.map((text) => [/"mapVersion": (\d+)/.exec(text)?.[1], text.includes('"isOpen": true'), text.includes('person-501')]).toSorted(), [['1', false, true], ['3', true, false]]);
  // The site plays what is on this list, so each map stands there once and with its newest file.
  const { maps } = JSON.parse(git(remote, 'show', 'main:maps.json')) as { readonly maps: readonly { readonly map: string }[] };
  assert.deepEqual(maps.map(({ map }) => map), ['8liam/crate-steps', MAP, '8liam/long-bend']);
  const { output: refused } = await judge(18, 507, formText(MAP, await play(0)));
  assert.equal(refused, 'Turned away: other-map.\n');
});

test('a new folder is written down for the account that has its name', async () => {
  const mapper = join(base, 'new-folders');
  git(base, 'clone', '--quiet', remote, 'new-folders');
  const good = await readFile(join(ROOT, 'maps', '8liam', 'crate-steps.json'), 'utf8');
  for (const [owner, yaw] of [['some-one', 2], ['nobody', 3]] as const) {
    await mkdir(join(mapper, 'maps', owner));
    await writeFile(join(mapper, 'maps', owner, 'crate-steps.json'), good.replace('"yaw": 0', `"yaw": ${yaw}`));
  }
  git(mapper, 'add', '--all');
  git(mapper, 'commit', '--quiet', '--message', 'two people');
  git(mapper, 'push', '--quiet', 'origin', 'main');
  const { code, output } = await runScript(await makeJob('sync'), 'sync-boards.ts', { GITHUB_TOKEN: 'a-token' });
  assert.equal(code, 0, output);
  assert.match(output, /GitHub knows no account nobody/);
  assert.deepEqual(filesOnMain().filter((name) => name.startsWith('owners/')), ['owners/8liam.json', 'owners/some-one.json']);
  assert.deepEqual(JSON.parse(git(remote, 'show', 'main:owners/some-one.json')), { version: 1, id: STRANGER.id });
  assert.deepEqual(JSON.parse(git(remote, 'show', 'main:owners/8liam.json')), { version: 1, id: OWNER.id });
});

test('a run that was taken away stays away', async () => {
  const run = await play(21);
  const { job } = await judge(30, 530, formText('8liam/first-hops', run));
  assert.match((await store(30, 530, job)).output, /Turned away|Stored/);
  const folder = await makeJob('take-away');
  const path = filesOnMain().find((name) => /^runs\/[0-9a-f]{64}\/128\/501\.json$/.test(name)) ?? '';
  const take = (file: string): Promise<Ended> => new Promise((settle) => {
    execFile(process.execPath, [join(folder, 'board', 'scripts', 'take-away.ts'), file], (error, stdout, stderr) => settle({ code: error === null ? 0 : 1, output: stdout + stderr }));
  });
  for (const wrong of ['', 'runs/x/128/501.json', `../${path}`, path.replace('501', '999')]) assert.equal((await take(wrong)).code, 1);
  const { code, output } = await take(path);
  assert.equal(code, 0, output);
  const board = join(folder, 'board');
  assert.deepEqual(git(board, 'status', '--porcelain', '--untracked-files=all').trimEnd().split('\n').map((line) => line.slice(0, 2)), [' M', ' D', '??']);
  assert.ok(output.includes('removed.json'));
});
