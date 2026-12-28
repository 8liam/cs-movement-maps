import { askGitHub } from './github.ts';

function has<Key extends string>(value: unknown, key: Key): value is Record<Key, unknown> {
  return typeof value === 'object' && value !== null && key in value;
}

/** The number of the account that has this name now, or null when none has it. */
export async function findAccount(name: string): Promise<number | null> {
  const response = await askGitHub('GET', `users/${encodeURIComponent(name)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to a question about an account.`);
  const answer: unknown = await response.json();
  const isThisOne = has(answer, 'login') && typeof answer.login === 'string' && answer.login.toLowerCase() === name;
  if (!isThisOne || !has(answer, 'id') || !Number.isSafeInteger(answer.id)) throw new Error('GitHub said something about an account that is not understood here.');
  return Number(answer.id);
}
