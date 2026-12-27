/**
 * How often a rate limit stopped an account (book.ts `limited`). A script can be refused many
 * times a second, so those of a few seconds are counted together: who it is, is looked up once.
 * Whoever isn't signed in is counted nowhere.
 */
import { waitUntil } from 'cloudflare:workers';
import { getUser, isKeyRequest, keyRequester, type Env } from '../account/routes.ts';
import { countUsage } from './count.ts';

const TOGETHER_MS = 10_000;
/** The most callers counted at once by one isolate. */
const MAX_CALLERS = 500;

/** By what the caller proves who they are with, for those few seconds only. */
const waiting = new Map<string, { request: Request; times: number }>();

export function countLimited(request: Request, env: Env, wait = TOGETHER_MS): void {
	const proof = request.headers.get('Authorization') ?? request.headers.get('Cookie');
	if (!proof) return;
	const seen = waiting.get(proof);
	if (seen) return void seen.times++;
	if (waiting.size >= MAX_CALLERS) return;
	// Only its headers: the body was read, or never will be.
	const first = { request: new Request(request.url, { headers: request.headers }), times: 1 };
	waiting.set(proof, first);
	waitUntil(
		(async () => {
			await new Promise((resolve) => setTimeout(resolve, wait));
			waiting.delete(proof);
			const account = isKeyRequest(first.request)
				? (await keyRequester(first.request, env))?.requester.userId
				: (await getUser(first.request, env))?.userId;
			if (account) countUsage(env, account, 'limited', first.times);
		})().catch((error: unknown) => console.error('usage limited', String(error)))
	);
}
