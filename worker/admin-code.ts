/**
 * What an admin's session has to do again before the acts that can't be taken back (Trevor,
 * 2026-12-27): a code of the second step from the last STEP_FRESH_MS. Someone at an open laptop
 * is signed in and may have its email open too, so neither of those is enough.
 */
import type { CodeRequired } from '../src/lib/core/protocol/account/account-protocol.ts';
import { userStub, type Authenticated } from './account/objects.ts';
import type { Env } from './account/routes.ts';
import { noStore } from './http.ts';
import { logSecurity } from './security-log.ts';

export type AdminSession = Authenticated & { userId: string };

const refuse = (error: string, status: number): Response =>
	Response.json({ error, code: true } satisfies CodeRequired, { status, headers: noStore });

/**
 * Undefined once the session may go on: it typed a code lately, or `code` is right, which then
 * counts for the next STEP_FRESH_MS. `once` wants a code for this act alone, whatever was typed
 * lately. Only for a session `isAdmin` already let in, so an account
 * with no second step is the local server's.
 */
export async function askForCode(
	env: Env,
	auth: AdminSession,
	code: unknown,
	now: number,
	once?: 'once'
): Promise<Response | undefined> {
	if (auth.secondStep === 'none' || (auth.stepFresh && !once)) return undefined;
	if (typeof code !== 'string' || !code || code.length > 40) {
		return refuse('Enter a code from your authenticator app.', 403);
	}
	const result = await userStub(env, auth.userId).enterSecondStep(code, auth.sessionId, now, !once);
	if (result.ok) {
		logSecurity('second-step-passed', { account: auth.userId });
		return undefined;
	}
	logSecurity('second-step-refused', { account: auth.userId, reason: result.reason });
	return result.reason === 'day'
		? refuse('You’ve entered too many wrong codes today. Sign in again with a backup code.', 429)
		: refuse('That code isn’t right, or has already been used. Wait for the next one.', 403);
}
