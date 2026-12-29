import { PICTURE } from './config.ts';

/** Tables and the start of a picture that is drawn at once or in steps. Nothing with words or a place in it. */
const PLAIN_PARTS = new Set([0xdb, 0xc4, 0xdd]);
const FRAMES = new Set([0xc0, 0xc2]);
const SCAN = 0xda;
const END = 0xd9;
/** What browsers write besides: that it is a JPEG, and what its colours mean. */
const NAMED_PARTS: ReadonlyMap<number, string> = new Map([[0xe0, 'JFIF\0'], [0xe2, 'ICC_PROFILE\0']]);

function isInScan(byte: number | undefined): boolean {
  return byte === 0 || (byte !== undefined && byte >= 0xd0 && byte <= 0xd7);
}

/** The first mark after the lines of a scan. */
function endOfScan(bytes: Buffer, from: number): number {
  let at = from;
  while (at < bytes.length && !(bytes[at] === 0xff && !isInScan(bytes[at + 1]))) at++;
  return at;
}

/**
 * Says why these bytes are no picture of a map, or null. It walks through all parts of the file, so that nothing
 * else can hide in it or behind it. Whether the lines in it can be drawn is not looked at.
 */
export function problemOfPicture(bytes: Buffer): string | null {
  if (bytes.length > PICTURE.bytes) return 'it is too large';
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) return 'it is no JPEG';
  let hasFrame = false;
  let hasScan = false;
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return 'it has a broken part';
    const kind = bytes[at + 1] ?? 0;
    if (kind === END) {
      if (!hasScan) return 'there is no picture in it';
      return at + 2 === bytes.length ? null : 'something comes after its end';
    }
    if (at + 4 > bytes.length) break;
    const length = bytes.readUInt16BE(at + 2);
    const next = at + 2 + length;
    if (length < 2 || next > bytes.length) break;
    const body = bytes.subarray(at + 4, next);
    const name = NAMED_PARTS.get(kind);
    if (FRAMES.has(kind)) {
      if (hasFrame || body.length < 6) return 'it has a broken part';
      if (body.readUInt16BE(1) !== PICTURE.height || body.readUInt16BE(3) !== PICTURE.width) return 'it has another size';
      hasFrame = true;
    } else if (kind === SCAN) {
      if (!hasFrame) return 'it has a broken part';
      hasScan = true;
    } else if (name === undefined ? !PLAIN_PARTS.has(kind) : !body.subarray(0, name.length).equals(Buffer.from(name, 'latin1'))) {
      return 'it has a part that no picture of a map has';
    }
    at = kind === SCAN ? endOfScan(bytes, next) : next;
  }
  return 'it ends too early';
}
