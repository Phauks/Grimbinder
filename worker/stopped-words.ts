/**
 * What people post for others to see, refused when it has a word the app stops (core/words;
 * Trevor, 2026-12-25). Each route asks once it knows who is posting, before it keeps anything.
 */
import { stoppedIn } from '../src/lib/core/words/stopped-words.ts';
import type { WordRefusal } from '../src/lib/core/protocol/account/account-protocol.ts';
import { noStore } from './http.ts';

/** The refusal for the first of `written` with a stopped word; undefined when all may be posted. */
export function refuseWords(...written: unknown[]): Response | undefined {
	let stopped: string | undefined;
	for (const one of written) stopped ??= stoppedIn(one);
	if (stopped === undefined) return undefined;
	const body: WordRefusal = { error: `You can’t post “${stopped}” here.`, stopped };
	return Response.json(body, { status: 422, headers: noStore });
}
