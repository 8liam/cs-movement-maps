export const REMOTE = 'origin';
/** How often a push is tried when somebody else pushed first, and milliseconds before the next try. */
export const PUSH_TRIES = 6;
export const PUSH_WAIT = 1500;
/** The same for asking GitHub, when it has a bad moment. */
export const ASK_TRIES = 4;
export const ASK_WAIT = 2000;
export const ASK_TIMEOUT = 20_000;

/** The account that commits of workflows belong to. */
export const COMMITTER = {
  name: 'github-actions[bot]',
  email: '41898282+github-actions[bot]@users.noreply.github.com',
} as const;

/** Bytes that git may print. */
export const GIT_OUTPUT = 32 * 1024 * 1024;
/** The list of the maps that sites read, and the number of its format. */
export const LIST_FILE = 'maps.json';
export const LIST_VERSION = 1;
/** The records of all open boards, for pages that show them, and the number of its format. */
export const RECORDS_FILE = 'records.json';
export const RECORDS_VERSION = 1;
/** The most entries in its lists. */
export const RECORDS_LIMITS = { best: 10, players: 100, newest: 20, from: 10 } as const;
/** Points of a player: `run` for each place in a list, and a bonus for a good one. */
export const POINTS = {
  run: 10,
  /** From the first place on. */
  places: [90, 70, 55, 45, 40, 35, 30, 25, 20, 15],
  /** After those, up to and with the place `last`. */
  ranges: [
    { last: 20, bonus: 10 },
    { last: 50, bonus: 5 },
  ],
  /** The bonus is never more than this for each person behind, so that an empty map gives little. */
  perPersonBehind: 30,
  share: { pro: 1, tp: 0.5 },
} as const;
/** The tick rate that a map is played with when its file names no other, and the only other one. */
export const USUAL_TICK_RATE = 128;
export const OTHER_TICK_RATE = 64;
