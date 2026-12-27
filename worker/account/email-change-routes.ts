/** `/api/account/email/*`: moving an account to another address, once that is proved to be theirs. */
import {
	cleanEmail,
	normaliseCode,
	normaliseEmail,
	type StartResponse,
	type UserResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { fail, json } from '../friends/routes.ts';
import { allowed } from '../rate-limits.ts';
import { logSecurity } from '../security-log.ts';
import { withGiverNames } from './gift-names.ts';
import { namesOwner, teamRole } from '../admins.ts';
import { codeRefused } from './confirm-routes.ts';
import { changeEmailCode, emailChangedNotice, emailSender } from './email.ts';
import { emailStub, userStub, type Authenticated, type ChangeResult } from './objects.ts';
import { readBody, type Env } from './routes.ts';

/**
 * An owner is named by address in Cloudflare, so the new one goes there first: otherwise the
 * change would end their own role.
 */
async function ownerAway(
	env: Env,
	url: URL,
	user: { id: string; email: string },
	email: string
): Promise<Response | undefined> {
	if ((await teamRole(env, url, user)) !== 'owner') return undefined;
	if (await namesOwner(env, email)) return undefined;
	return fail(409, 'You’re an owner. Add the new address to OWNER_EMAILS in Cloudflare first.');
}

/** `POST /api/account/email/start`: sends a code to the new address. */
export async function startEmailChange(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const sender = emailSender(env, url);
	if (sender.delivery === 'unavailable') {
		return fail(503, 'Email isn’t available on this site yet.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await allowed(env, env.AUTH_STARTS, caller))) {
		return fail(429, 'You’ve asked for too many codes. Wait a minute, then try again.');
	}
	const email = cleanEmail((await readBody(request))?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	if (email === auth.user.email) return fail(400, 'That’s already your email address.');
	const away = await ownerAway(env, url, auth.user, email);
	if (away) return away;
	const result = await emailStub(env, email).startChange(auth.userId, Date.now());
	if (!result.ok) {
		return fail(429, 'We’ve sent too many codes to this address. Wait an hour, then try again.');
	}
	try {
		await sender.send(changeEmailCode(email, result.code));
	} catch (e) {
		console.error('Change-email code failed', e);
		return fail(502, 'We couldn’t send the email. Try again later.');
	}
	const response: StartResponse =
		sender.delivery === 'preview'
			? { delivery: 'preview', preview: { code: result.code, link: '' } }
			: { delivery: sender.delivery };
	return json(response);
}

/**
 * `POST /api/account/email/verify`: the new address now points at this account, the
 * account's email is the new one, the old address is released and told.
 */
export async function verifyEmailChange(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	const code = normaliseCode(body?.code);
	if (!email || !code) return fail(400, 'Enter the code from the email.');
	const away = await ownerAway(env, url, auth.user, email);
	if (away) return away;
	const result = (await emailStub(env, email).confirmChange(
		auth.userId,
		code,
		Date.now()
	)) as ChangeResult;
	if (!result.ok) {
		return result.reason === 'taken'
			? fail(409, 'That address already has an account. Delete that account first to use it here.')
			: codeRefused(result.reason, 'Try again tomorrow.');
	}
	const user = userStub(env, auth.userId);
	const changed = await user.setEmail(email);
	// The same address with different capitals stays this account's; only its spelling changes.
	if (changed.old && normaliseEmail(changed.old) !== normaliseEmail(email)) {
		await emailStub(env, changed.old).forget(auth.userId);
		try {
			await emailSender(env, url).send(emailChangedNotice(changed.old, email));
		} catch (e) {
			// The change is done; a lost notice shouldn't undo or fail it.
			console.error('Email-changed notice failed', e);
		}
	}
	logSecurity('email-changed', { account: auth.userId });
	return json({ user: await withGiverNames(env, changed.user!) } satisfies UserResponse);
}
