/** Takes the result of the first job, puts the run into the files and answers the issue. */
import { join } from 'node:path';
import { BOARD_LIMITS, BoardFolder, answerFor, readResult, storeRun } from 'cs-movement-course/board';
import type { AcceptedRun, Refusal, RunResult, Storing } from 'cs-movement-course/board';
import { publish } from './lib/git.ts';
import { answerIssue } from './lib/issues.ts';
import { writeRecords } from './lib/records.ts';
import { ROOT, need, needNumber, readLimited, today } from './lib/surroundings.ts';

const issue = needNumber('ISSUE');
const person = needNumber('PERSON');

/** Null when there is none, or when it is not one for this issue of this person. */
async function findResult(): Promise<RunResult | null> {
  try {
    const result = readResult(await readLimited(join(need('RUNNER_TEMP'), 'result', 'result.json'), BOARD_LIMITS.resultFile));
    return result?.issue === issue && result.user.id === person ? result : null;
  } catch {
    return null;
  }
}

/** The records are only for looking at, so a run is never lost because of them. "Boards" makes them again. */
async function updateRecords(): Promise<readonly string[]> {
  try {
    return await writeRecords(ROOT);
  } catch (error) {
    console.log('The records could not be written.', error);
    return [];
  }
}

/** Null when the run is on the board, or why it is not. */
async function store(accepted: AcceptedRun): Promise<Refusal | null> {
  const folder = new BoardFolder(ROOT);
  const { storing } = await publish(ROOT, need('GITHUB_TOKEN'), async () => {
    const found: Storing = await storeRun(folder, accepted, today());
    const paths = found.kind === 'stored' ? found.paths : [];
    return {
      storing: found,
      // Without paths the run was there already. Otherwise the board is written by now.
      paths: paths.length === 0 ? [] : [...paths, ...(await updateRecords())],
      message: `board(${accepted.run.map}): add the run of issue ${issue}`,
    };
  });
  return storing.kind === 'stored' ? null : storing.reason;
}

const result = await findResult();
let reason: Refusal | null = 'failed';
try {
  if (result !== null) reason = result.kind === 'accepted' ? await store(result) : result.reason;
} catch (error) {
  console.log('The run could not be stored.', error);
}
await answerIssue(issue, answerFor(reason));
console.log(reason === null ? 'Stored.' : `Turned away: ${reason}.`);
if (reason === 'failed') process.exitCode = 1;
