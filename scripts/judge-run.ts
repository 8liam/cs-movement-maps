/** Reads the issue of the event, plays its run and writes a small result. May only read. */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BOARD_LIMITS, judgeIssue, readIssueEvent, resultText } from 'cs-movement-course/board';
import { ROOT, need, readLimited, today } from './lib/surroundings.ts';

const event = readIssueEvent(await readLimited(need('GITHUB_EVENT_PATH'), BOARD_LIMITS.eventFile));
const result = await judgeIssue(ROOT, event, today());
await writeFile(join(need('RUNNER_TEMP'), 'result.json'), resultText(result));
console.log(result.kind === 'accepted' ? `Good, with ${result.run.ticks} ticks.` : `Turned away: ${result.reason}.`);
