import { setTimeout as wait } from 'node:timers/promises';
import { ASK_TIMEOUT, ASK_TRIES, ASK_WAIT } from './config.ts';
import { need } from './surroundings.ts';

/** Asks GitHub, and again when it has a bad moment. The answer may still be a no. */
export async function askGitHub(method: 'GET' | 'POST' | 'PATCH', path: string, body?: Readonly<Record<string, string>>): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${need('GITHUB_API_URL')}/${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${need('GITHUB_TOKEN')}`,
        'content-type': 'application/json',
        'user-agent': 'board-workflow',
        'x-github-api-version': '2022-11-28',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(ASK_TIMEOUT),
    });
    if (response.status < 500 || attempt === ASK_TRIES) return response;
    await wait(ASK_WAIT * attempt);
  }
}
