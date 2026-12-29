/** Tries the rule for points on boards of many sizes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pointsFor } from '../scripts/lib/points.ts';

const SIZES = [1, 2, 3, 5, 10, 11, 20, 21, 50, 51, 300] as const;

function board(count: number, list: 'pro' | 'tp' = 'pro'): readonly number[] {
  return Array.from({ length: count }, (_, index) => pointsFor(list, index + 1, count));
}

test('small boards give little', () => {
  assert.deepEqual(board(1), [10]);
  assert.deepEqual(board(2), [40, 10]);
  assert.deepEqual(board(3), [70, 40, 10]);
  assert.deepEqual(board(5), [100, 80, 65, 40, 10]);
});

test('large boards give the whole bonus', () => {
  const points = board(300);
  assert.deepEqual(points.slice(0, 11), [100, 80, 65, 55, 50, 45, 40, 35, 30, 25, 20]);
  assert.deepEqual([20, 21, 50, 51, 300].map((place) => points[place - 1]), [20, 15, 15, 10, 10]);
});

test('teleports count half, in whole points', () => {
  assert.deepEqual(board(1, 'tp'), [5]);
  assert.deepEqual(board(5, 'tp'), [50, 40, 32, 20, 5]);
});

test('a better place never gives less, and one more person behind never takes any away', () => {
  for (const list of ['pro', 'tp'] as const) {
    for (const count of SIZES) {
      const points = board(count, list);
      const larger = board(count + 1, list);
      for (const [index, own] of points.entries()) {
        assert.ok(own >= (points[index + 1] ?? 0), `place ${index + 1} of ${count}`);
        assert.ok((larger[index] ?? 0) >= own, `place ${index + 1} of ${count}, and one more`);
      }
    }
  }
});
