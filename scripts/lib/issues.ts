import type { Answer } from 'cs-movement-course/board';
import { askGitHub } from './github.ts';
import { need } from './surroundings.ts';

async function change(method: 'POST' | 'PATCH', path: string, body: Readonly<Record<string, string>>): Promise<void> {
  const { ok, status } = await askGitHub(method, `repos/${need('GITHUB_REPOSITORY')}/${path}`, body);
  if (!ok) throw new Error(`GitHub answered ${status} to ${method} ${path}.`);
}

/** Says one of the fixed sentences, and closes the issue unless a person has to look at it. */
export async function answerIssue(issue: number, { text, state }: Answer): Promise<void> {
  await change('POST', `issues/${issue}/comments`, { body: text });
  if (state !== 'open') await change('PATCH', `issues/${issue}`, { state: 'closed', state_reason: state });
}
