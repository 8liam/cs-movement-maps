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

/** The pictures of the maps, and the file that says which picture belongs to which text of a map. */
export const PICTURES_FOLDER = 'pictures';
export const PICTURES_FILE = 'pictures.json';
export const PICTURES_VERSION = 1;
/** Raise it when pictures look another way in a new version of the package. Then all of them are drawn again. */
export const PICTURE_STYLE = 1;
/** What sites are told to expect. Bytes with room to spare over what the tool makes. */
export const PICTURE = { width: 1200, height: 630, bytes: 200_000 } as const;
/** Between the two jobs of the workflow, in the folder for things that go away. */
export const DRAWN_FOLDER = 'pictures';
/** Where the package has its tool. A version from before the pictures has none. */
export const PICTURE_TOOL = 'node_modules/cs-movement-course/tools/pictures/run.ts';
/** Milliseconds for all maps of a run. What is drawn by then is stored, and the next run draws the others. */
export const DRAW_TIMEOUT = 10 * 60_000;
