import { setTimeout as wait } from 'node:timers/promises';
import type { Answer } from 'cs-movement-course/board';
import { ASK_TIMEOUT, ASK_TRIES, ASK_WAIT } from './config.ts';
import { need } from './surroundings.ts';

async function ask(method: 'POST' | 'PATCH', path: string, body: Readonly<Record<string, string>>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${need('GITHUB_API_URL')}/repos/${need('GITHUB_REPOSITORY')}/${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${need('GITHUB_TOKEN')}`,
        'content-type': 'application/json',
        'user-agent': 'board-workflow',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ASK_TIMEOUT),
    });
    if (response.ok) return;
    if (response.status < 500 || attempt === ASK_TRIES) throw new Error(`GitHub answered ${response.status} to ${method} ${path}.`);
    await wait(ASK_WAIT * attempt);
  }
}

/** Says one of the fixed sentences, and closes the issue unless a person has to look at it. */
export async function answerIssue(issue: number, { text, state }: Answer): Promise<void> {
  await ask('POST', `issues/${issue}/comments`, { body: text });
  if (state !== 'open') await ask('PATCH', `issues/${issue}`, { state: 'closed', state_reason: state });
}
