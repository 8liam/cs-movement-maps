/** What a run is worth. The README has the same rule in words. */
import { POINTS } from './config.ts';

function placeBonus(place: number): number {
  return POINTS.places[place - 1] ?? POINTS.ranges.find(({ last }) => place <= last)?.bonus ?? 0;
}

/** The points for one place in one list of `count` people. */
export function pointsFor(list: keyof typeof POINTS.share, place: number, count: number): number {
  const bonus = Math.min(placeBonus(place), POINTS.perPersonBehind * (count - place));
  return Math.floor((POINTS.run + bonus) * POINTS.share[list]);
}
