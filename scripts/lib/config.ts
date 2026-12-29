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
