/**
 * Proving whose account it is: `/api/account/confirm*` before a big change to an account
 * (Trevor, 2026-12-22), and `/api/account/second-step/*`, the second step at an admin's sign-in.
 */
import {
	normaliseCode,
	type CodeRequired,
	type ConfirmRequired,
	type SecondStepKey,
	type SecondStepRequired,
	type SecondStepSetUp,
	type StartResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { WEBHOOKS_API } from '../../src/lib/core/protocol/account/webhooks.ts';
import { APP_NAME } from '../../src/lib/core/brand.ts';
import { emailAdmins } from '../admin-emails.ts';
import { teamRole } from '../admins.ts';
import { fail, json } from '../friends/routes.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox } from '../report-box.ts';
import { logSecurity } from '../security-log.ts';
import { confirmCode, emailSender, stepReplacedEmail } from './email.ts';
import { emailStub, userStub, type Authenticated, type CodeRefusal } from './objects.ts';
import { readBody, type Env } from './routes.ts';

/** Why a code was refused, for the person typing it; `other` is what still works on a limited day. */
export function codeRefused(reason: CodeRefusal, other: string): Response {
	const message = {
		expired: 'This code has expired. Send a new one.',
		wrong: 'That code isn’t right. Check the email and try again.',
		'too-many': 'You’ve entered too many wrong codes. Send a new one.',
		day: `Too many wrong codes for this address today. ${other}`
	}[reason];
	return fail(reason === 'wrong' ? 401 : reason === 'day' ? 429 : 410, message);
}

/** What needs `auth.confirmed`: whatever would let someone else keep the account, or end it. */
function needsConfirm(path: string, method: string): boolean {
	return (
		(path === '/api/account/confirm' && method === 'GET') ||
		path.startsWith('/api/account/email/') ||
		(path === '/api/account/password' && method === 'PUT') ||
		(path === '/api/account' && method === 'DELETE') ||
		(path === '/api/account/keys' && method === 'POST') ||
		(/^\/api\/account\/keys\/[\w-]+$/.test(path) && method === 'PUT') ||
		(path === WEBHOOKS_API && method === 'POST') ||
		(path.startsWith(`${WEBHOOKS_API}/`) && method === 'PUT') ||
		path === '/api/account/second-step/start' ||
		path === '/api/account/second-step/finish'
	);
}

/** What a session must do before a request that needs its owner; undefined once it has. */
export function proveFirst(auth: Authenticated): Response | undefined {
	if (!auth.confirmed) {
		return json({ error: 'Confirm it’s you first.', confirm: true } satisfies ConfirmRequired, 403);
	}
	if (auth.secondStep === 'asked') {
		return json(
			{
				error: 'Enter your 2-Factor Authentication code first.',
				secondStep: true
			} satisfies SecondStepRequired,
			403
		);
	}
	return undefined;
}

/** `POST /api/account/confirm/start`: emails the account's own address a code. */
async function startConfirm(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated
): Promise<Response> {
	const sender = emailSender(env, url);
	if (sender.delivery === 'unavailable') {
		return fail(503, 'Email isn’t available on this site yet.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await allowed(env, env.AUTH_STARTS, caller))) {
		return fail(429, 'You’ve asked for too many codes. Wait a minute, then try again.');
	}
	const { email } = auth.user;
	const result = await emailStub(env, email).startConfirm(Date.now());
	if (!result.ok) {
		return fail(429, 'We’ve sent too many codes to this address. Wait an hour, then try again.');
	}
	try {
		await sender.send(confirmCode(email, result.code));
	} catch (e) {
		console.error('Confirm code failed', e);
		return fail(502, 'We couldn’t send the email. Try again later.');
	}
	const response: StartResponse =
		sender.delivery === 'preview'
			? { delivery: 'preview', preview: { code: result.code, link: '' } }
			: { delivery: sender.delivery };
	return json(response);
}

/**
 * `POST /api/account/confirm`: the password or an emailed code proves that whoever holds this
 * signed-in device is the account's owner, for CONFIRMED_MS. Wrong ones count with sign-in's.
 */
async function confirm(
	request: Request,
	env: Env,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const body = await readBody(request);
	const code = normaliseCode(body?.code);
	const password = typeof body?.password === 'string' ? body.password : '';
	const now = Date.now();
	const user = userStub(env, auth.userId);
	const record = emailStub(env, auth.user.email);
	if (password) {
		if ((await record.passwordOwner(now)).limited) {
			return fail(429, 'You’ve entered too many wrong passwords. Use a code instead.');
		}
		if (!(await user.checkPassword(password))) {
			await record.passwordFailed(now);
			logSecurity('confirm-refused', { account: auth.userId, by: 'password' });
			return fail(401, 'That isn’t your password.');
		}
	} else if (code) {
		const result = await record.checkConfirm(code, now);
		if (!result.ok) {
			logSecurity('confirm-refused', { account: auth.userId, by: 'code', reason: result.reason });
			return codeRefused(
				result.reason,
				auth.user.hasPassword ? 'Use your password.' : 'Sign in again with the link we email you.'
			);
		}
	} else return fail(400, 'Enter your password or the code from the email.');
	await user.confirmSession(auth.sessionId, now);
	logSecurity('confirmed', { account: auth.userId, by: password ? 'password' : 'code' });
	return json({ ok: true });
}

/**
 * `/api/account/second-step/*`, for admins' and moderators' accounts: `start` a new authenticator app, `finish` with
 * a code from it, and `enter` one after signing in. A set-up step is replaced only by a
 * session that passed it (`needsConfirm`) in the last STEP_FRESH_MS, so an open laptop isn't
 * enough, and every admin hears of it.
 */
async function secondStep(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string },
	action: string
): Promise<Response> {
	if (!(await teamRole(env, url, auth.user))) return fail(404, 'Not found.');
	const user = userStub(env, auth.userId);
	const now = Date.now();
	if (action === 'start') {
		if (auth.secondStep === 'passed' && !auth.stepFresh) {
			return json(
				{ error: 'Enter a code from the app you have now.', code: true } satisfies CodeRequired,
				403
			);
		}
		const key = await user.startSecondStep(now);
		const name = encodeURIComponent(`${APP_NAME}:${auth.user.email}`);
		const link = `otpauth://totp/${name}?secret=${key}&issuer=${encodeURIComponent(APP_NAME)}`;
		return json({ key, link } satisfies SecondStepKey);
	}
	const typed = (await readBody(request))?.code;
	if (typeof typed !== 'string' || typed.length > 40) return fail(400, 'Enter the code.');
	if (action === 'finish') {
		const code = normaliseCode(typed);
		const codes = code && (await user.finishSecondStep(code, auth.sessionId, now));
		if (!codes) return fail(400, 'That code isn’t right. Check the app, or scan again.');
		logSecurity('second-step-set-up', { account: auth.userId });
		if (auth.secondStep === 'passed') {
			await reportBox(env).addLog({ at: now, admin: auth.userId, action: 'step-replaced' });
			await emailAdmins(env, url, (to) => stepReplacedEmail(to, auth.user.username));
		}
		return json({ codes } satisfies SecondStepSetUp);
	}
	const result = await user.enterSecondStep(typed, auth.sessionId, now);
	if (!result.ok) {
		logSecurity('second-step-refused', { account: auth.userId, reason: result.reason });
		return result.reason === 'day'
			? fail(429, 'You’ve entered too many wrong codes today. Use a backup code.')
			: fail(401, 'That code isn’t right, or has already been used. Wait for the next one.');
	}
	logSecurity('second-step-passed', { account: auth.userId });
	return json({ ok: true });
}

/**
 * The routes that prove whose account it is, and the answer to a request that must wait for
 * one of them. Undefined when the request may go on.
 */
export async function handleConfirm(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response | undefined> {
	const path = url.pathname;
	const method = request.method;
	if (path === '/api/account/confirm/start' && method === 'POST') {
		return startConfirm(request, env, url, auth);
	}
	if (path === '/api/account/confirm' && method === 'POST') return confirm(request, env, auth);
	const first = needsConfirm(path, method) && proveFirst(auth);
	if (first) return first;
	if (path === '/api/account/confirm' && method === 'GET') return json({ ok: true });
	const step = /^\/api\/account\/second-step\/(start|finish|enter)$/.exec(path);
	if (step && method === 'POST') return secondStep(request, env, url, auth, step[1]);
	return undefined;
}
