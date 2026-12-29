/** The checks of the job that stores the pictures, on files that the other job could leave. Needs the package in node_modules, see the README. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { DRAWN_FOLDER, PICTURE } from '../scripts/lib/config.ts';
import { problemOfPicture } from '../scripts/lib/jpeg.ts';
import { drawnName, missingPictures, storePictures, wantedPictures } from '../scripts/lib/pictures.ts';
import { writeMapList } from '../scripts/lib/map-list.ts';

const ROOT = resolve(import.meta.dirname, '..');
const MAP = '8liam/first-hops';
const COPIED = ['.gitattributes', 'maps', 'boards', 'owners', 'scripts', 'package.json'];

function part(kind: number, body: Buffer): Buffer {
  const head = Buffer.from([0xff, kind, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

interface Shape {
  readonly width?: number;
  readonly height?: number;
  /** Between the start and the frame. */
  readonly more?: Buffer;
  readonly scan?: Buffer;
}

/** As a browser writes it, as far as its parts go. `scan` makes one differ from another. */
function jpeg({ width = PICTURE.width, height = PICTURE.height, more = Buffer.alloc(0), scan = Buffer.from([1, 0xff, 0, 2, 0xff, 0xd0, 3]) }: Shape = {}): Buffer {
  const frame = Buffer.from([8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  frame.writeUInt16BE(height, 1);
  frame.writeUInt16BE(width, 3);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    part(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    more,
    part(0xdb, Buffer.alloc(65, 1)),
    part(0xc0, frame),
    part(0xc4, Buffer.alloc(20, 1)),
    part(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    scan,
    Buffer.from([0xff, 0xd9]),
  ]);
}

let base: string;
let root: string;
let drawn: string;

async function wantedOf(map: string): Promise<string> {
  const wanted = (await wantedPictures(root)).find((one) => one.map === map);
  assert.ok(wanted);
  return join(drawn, drawnName(wanted));
}

async function listed(): Promise<Record<string, string | undefined>> {
  const { maps } = JSON.parse(await readFile(join(root, 'maps.json'), 'utf8')) as { maps: { map: string; picture?: string }[] };
  return Object.fromEntries(maps.map(({ map, picture }) => [map, picture]));
}

async function stored(): Promise<readonly string[]> {
  const files = await readdir(join(root, 'pictures'), { recursive: true, withFileTypes: true }).catch(() => []);
  return files.filter((file) => file.isFile()).map(({ name }) => name).toSorted();
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'pictures-test-'));
});

beforeEach(async () => {
  const job = await mkdtemp(join(base, 'job-'));
  root = join(job, 'board');
  drawn = join(job, DRAWN_FOLDER);
  await mkdir(drawn);
  for (const name of COPIED) await cp(join(ROOT, name), join(root, name), { recursive: true });
  await writeMapList(root);
});

after(() => rm(base, { recursive: true, force: true }));

test('takes a JPEG of the right size, and nothing that is something else too', () => {
  assert.equal(problemOfPicture(jpeg()), null);
  assert.equal(problemOfPicture(jpeg({ more: part(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01profile', 'latin1')) })), null);
  const bad: readonly (readonly [string, Buffer])[] = [
    ['empty', Buffer.alloc(0)],
    ['a page', Buffer.from('<!doctype html><script>alert(1)</script>')],
    ['a PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ['only a start', Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
    ['another width', jpeg({ width: 1201 })],
    ['another height', jpeg({ height: 1 })],
    ['cut off', jpeg().subarray(0, -2)],
    ['cut off in a part', jpeg().subarray(0, 40)],
    ['something behind it', Buffer.concat([jpeg(), Buffer.from('PK\x03\x04')])],
    ['a second one behind it', Buffer.concat([jpeg(), jpeg()])],
    ['a comment', jpeg({ more: part(0xfe, Buffer.from('<script>')) })],
    ['a place in it', jpeg({ more: part(0xe1, Buffer.from('Exif\0\0')) })],
    ['another thing that says it is colours', jpeg({ more: part(0xe2, Buffer.from('MPF\0')) })],
    ['too large', jpeg({ scan: Buffer.alloc(PICTURE.bytes, 1) })],
  ];
  for (const [name, bytes] of bad) assert.notEqual(problemOfPicture(bytes), null, name);
});

test('stores a picture under a name with its print, and the list of the maps has it', async () => {
  await writeFile(await wantedOf(MAP), jpeg());
  const { paths } = await storePictures(root, drawn);
  const file = (await listed())[MAP];
  assert.match(file ?? '', /^pictures\/8liam\/first-hops-[0-9a-f]{8}\.jpg$/);
  assert.deepEqual([...paths].toSorted(), ['maps.json', 'pictures.json', file]);
  assert.equal((await listed())['8liam/long-bend'], undefined);
  assert.ok(!(await missingPictures(root)).some(({ map }) => map === MAP));
  assert.deepEqual((await storePictures(root, drawn)).paths, []);
  // "Boards" writes the list as well.
  assert.deepEqual(await writeMapList(root), []);
});

test('keeps the old picture of a changed map until there is a new one, and then deletes it', async () => {
  await writeFile(await wantedOf(MAP), jpeg());
  await storePictures(root, drawn);
  const [old] = await stored();
  const file = join(root, 'maps', `${MAP}.json`);
  await writeFile(file, (await readFile(file, 'utf8')).replace('"First hops"', '"Second hops"'));
  assert.ok((await missingPictures(root)).some(({ map }) => map === MAP));
  await storePictures(root, drawn);
  assert.deepEqual(await stored(), [old]);
  await writeFile(await wantedOf(MAP), jpeg({ scan: Buffer.from([9]) }));
  await storePictures(root, drawn);
  const files = await stored();
  assert.equal(files.length, 1);
  assert.notEqual(files[0], old);
});

test('deletes the picture of a map that is gone', async () => {
  await writeFile(await wantedOf(MAP), jpeg());
  await storePictures(root, drawn);
  await rm(join(root, 'maps', `${MAP}.json`));
  const { paths } = await storePictures(root, drawn);
  assert.deepEqual(await stored(), []);
  assert.ok(paths.some((path) => path.startsWith('pictures/8liam/first-hops-')));
});

test('takes only the files that it waits for', async () => {
  await writeFile(join(drawn, 'first-hops.jpg'), jpeg());
  await writeFile(join(drawn, `${'a'.repeat(64)}.jpg`), jpeg());
  await mkdir(join(drawn, 'scripts'));
  await writeFile(join(drawn, 'scripts', 'store-run.ts'), 'process.exit(1)');
  await symlink(join(ROOT, 'package.json'), await wantedOf(MAP));
  await mkdir(await wantedOf('8liam/long-bend'));
  await writeFile(await wantedOf('8liam/crate-steps'), 'no picture');
  const { paths, notes } = await storePictures(root, drawn);
  assert.deepEqual(paths, []);
  assert.equal(notes.length, 3);
  assert.deepEqual(await stored(), []);
});

test('a broken pictures.json or a path out of the folder counts as no picture', async () => {
  const [wanted] = await wantedPictures(root);
  assert.ok(wanted);
  for (const text of ['{', '[]', JSON.stringify({ version: 1, pictures: [null, { ...wanted, file: '../../package.json' }, { ...wanted, file: 'maps.json' }] })]) {
    await writeFile(join(root, 'pictures.json'), text);
    assert.equal((await missingPictures(root)).length, (await wantedPictures(root)).length);
    await writeMapList(root);
    assert.ok(Object.values(await listed()).every((picture) => picture === undefined));
  }
});

test('the script commits and pushes, on top of what somebody else pushed in between', async () => {
  const git = (folder: string, ...args: readonly string[]): string =>
    execFileSync('git', ['-C', folder, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { encoding: 'utf8' });
  git(root, 'init', '--quiet', '-b', 'main');
  git(root, 'add', '--all');
  git(root, 'commit', '--quiet', '--message', 'start');
  const job = await mkdtemp(join(base, 'push-'));
  const remote = join(job, 'remote.git');
  git(job, 'clone', '--quiet', '--bare', root, remote);
  git(job, 'clone', '--quiet', `file://${remote}`, 'board');
  await mkdir(join(job, 'board', 'node_modules'));
  await symlink(join(ROOT, 'node_modules', 'cs-movement-course'), join(job, 'board', 'node_modules', 'cs-movement-course'));
  await writeFile(await wantedOf(MAP), jpeg());
  await cp(drawn, join(job, DRAWN_FOLDER), { recursive: true });
  git(root, 'commit', '--quiet', '--allow-empty', '--message', 'in between');
  git(root, 'push', '--quiet', remote, 'main');
  const { status, stderr } = spawnSync(process.execPath, [join(job, 'board', 'scripts', 'store-pictures.ts')], {
    env: { PATH: process.env['PATH'], HOME: job, RUNNER_TEMP: job, GITHUB_TOKEN: 'a-token' },
    encoding: 'utf8',
  });
  assert.equal(status, 0, stderr);
  assert.match(git(remote, 'ls-tree', '-r', '--name-only', 'main'), /pictures\/8liam\/first-hops-[0-9a-f]{8}\.jpg/);
  assert.deepEqual(git(remote, 'log', '--format=%s', 'main').trim().split('\n'), ['picture: draw the maps that are new or changed', 'in between', 'start']);
});
