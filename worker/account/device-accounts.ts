/**
 * Several accounts signed in on one device (Trevor, 2026-12-23: "Can we allow for multiple
 * accounts to be added at the same time, so users can swap between them?"): the list of them,
 * switching, and signing out of one or all. Each keeps the session it signed in with, so its year,
 * its days unused, its "Keep me signed in" and an admin's second step are its own, and switching
 * starts none of them again or counts as confirming it's you.
 */
import {
	MAX_DEVICE_ACCOUNTS,
	devicePictureApi,
	parseDevicePicturePath,
	type DeviceAccount,
	type DeviceAccounts
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { lookOf, sendPicture } from '../friends/looks.ts';
import { logSecurity } from '../security-log.ts';
import {
	activeCookie,
	activeSession,
	clearActive,
	clearWaiting,
	hasActive,
	setCookies,
	waitingCookie,
	waitingSessions,
	type SessionValue
} from './cookies.ts';
import { isAdminAccount } from '../admins.ts';
import { accountType } from './account-type.ts';
import { userStub, type Authenticated } from './objects.ts';
import { fail, json, readBody, sessionInfo, type Env } from './routes.ts';

type SignedIn = Authenticated & { userId: string };

const TOO_MANY = `You can add up to ${MAX_DEVICE_ACCOUNTS} accounts on a device. Sign out of one first.`;
const ENDED = 'You were signed out of that account. Add it again to use it.';

/**
 * Refuses a sign-in on a device that already holds as many accounts as it can, unless it is to
 * one of them (`owner`, whose address it is).
 */
export function noRoomForAccount(
	request: Request,
	owner: string | undefined
): Response | undefined {
	const waiting = waitingSessions(request);
	const held = waiting.length + (hasActive(request) ? 1 : 0);
	if (held < MAX_DEVICE_ACCOUNTS) return undefined;
	const holds = [activeSession(request), ...waiting].some((one) => one && one.userId === owner);
	return holds ? undefined : fail(409, TOO_MANY);
}

/**
 * The cookies for a new sign-in: the account in use until now waits beside it, and an earlier
 * sign-in of the same account ends, since nobody would use it again.
 */
export async function cookiesForSignIn(
	request: Request,
	env: Env,
	before: SignedIn | undefined,
	signedIn: { userId: string; value: string; remember: boolean }
): Promise<string[]> {
	const set = [activeCookie(signedIn.value, signedIn.remember)];
	if (before?.userId === signedIn.userId) {
		await userStub(env, before.userId).endSession(before.sessionId);
	} else if (before) {
		set.push(waitingCookie(activeSession(request)!, before.remember));
	}
	const same = waitingSessions(request).find(({ userId }) => userId === signedIn.userId);
	if (same) {
		await end(env, same);
		set.push(clearWaiting(same.userId));
	}
	return set;
}

/** Who a waiting sign-in is, without counting as using it. */
async function look(env: Env, session: SessionValue): Promise<SignedIn | undefined> {
	const found = await userStub(env, session.userId).authenticate(
		session.secret,
		Date.now(),
		undefined,
		false
	);
	return found && { ...found, userId: session.userId };
}

async function end(env: Env, session: SessionValue): Promise<void> {
	const found = await look(env, session);
	if (found) await userStub(env, session.userId).endSession(found.sessionId);
}

/** How a waiting account's Profile looks, all of it: this is the person whose it is. */
async function profileLook(env: Env, id: string): Promise<DeviceAccount['look']> {
	const own = await userStub(env, id)
		.look()
		.catch(() => undefined);
	if (!own) return undefined;
	const { avatar, frame, picture, flags } = lookOf(
		own,
		{ showLinks: false, showFlags: true },
		(rev) => devicePictureApi(id, rev)
	);
	return { avatar, frame, picture, flags };
}

/** `GET /api/auth/accounts/picture/<id>/<rev>`: the picture of an account waiting here. */
async function waitingPicture(
	request: Request,
	env: Env,
	{ id, rev }: { id: string; rev: number }
): Promise<Response> {
	const session = waitingSessions(request).find(({ userId }) => userId === id);
	const found = session && (await look(env, session));
	return found ? sendPicture(env, found.userId, rev, true) : fail(404, 'Not found');
}

/** `GET /api/auth/accounts`: the account in use and the waiting ones. Ended ones are dropped. */
async function list(
	request: Request,
	env: Env,
	url: URL,
	auth: SignedIn | undefined
): Promise<Response> {
	const row = async (found: SignedIn, inUse: boolean): Promise<DeviceAccount> => {
		const { id, email, username, icon } = found.user;
		const [{ pro }, admin, looks] = await Promise.all([
			accountType(env, url, found.userId, found),
			isAdminAccount(env, url, found.user),
			inUse ? undefined : profileLook(env, id)
		]);
		return {
			id,
			email,
			username,
			icon,
			inUse,
			admin,
			pro: pro === true,
			...(looks && { look: looks })
		};
	};
	const gone: string[] = [];
	const others = await Promise.all(
		waitingSessions(request).map(async (session) => {
			const found = await look(env, session);
			if (!found) gone.push(clearWaiting(session.userId));
			return found && row(found, false);
		})
	);
	const accounts = [auth && (await row(auth, true)), ...others].filter((a) => a !== undefined);
	return json({ accounts } satisfies DeviceAccounts, 200, setCookies(gone));
}

/** Puts a waiting sign-in in use, with these cookies besides. Undefined when it has ended. */
async function use(
	env: Env,
	url: URL,
	session: SessionValue,
	besides: string[]
): Promise<Response | undefined> {
	const found = await userStub(env, session.userId).authenticate(session.secret, Date.now());
	if (!found) return undefined;
	return json(
		await sessionInfo(env, url, { ...found, userId: session.userId }),
		200,
		setCookies([
			activeCookie(session.value, found.remember),
			clearWaiting(session.userId),
			...besides
		])
	);
}

/** `POST /api/auth/switch`: puts the account `id` in use, and the one in use waits. */
async function switchTo(
	request: Request,
	env: Env,
	url: URL,
	auth: SignedIn | undefined
): Promise<Response> {
	const id = (await readBody(request))?.id;
	const wanted = waitingSessions(request).find(({ userId }) => userId === id);
	if (!wanted) return fail(410, ENDED);
	const waits = auth ? [waitingCookie(activeSession(request)!, auth.remember)] : [];
	const answer = await use(env, url, wanted, waits);
	if (!answer) {
		return json({ error: ENDED }, 410, setCookies([clearWaiting(wanted.userId)]));
	}
	// Not from which: that would tie two accounts someone may keep apart.
	logSecurity('switched', { account: wanted.userId });
	return answer;
}

/**
 * `POST /api/auth/sign-out`: of the account in use, of a waiting one (`id`), or of every one
 * (`all`). Signing out of the one in use moves to the next account on the device. Answers with
 * who is in use after it.
 */
async function signOut(
	request: Request,
	env: Env,
	url: URL,
	auth: SignedIn | undefined
): Promise<Response> {
	const { id, all } = (await readBody(request)) ?? {};
	const waiting = waitingSessions(request);
	if (typeof id === 'string' && id !== auth?.userId) {
		const other = waiting.find(({ userId }) => userId === id);
		if (other) {
			await end(env, other);
			logSecurity('sign-out', { account: other.userId });
		}
		const gone = other ? [clearWaiting(other.userId)] : [];
		return json(await sessionInfo(env, url, auth), 200, setCookies(gone));
	}
	if (auth) {
		await userStub(env, auth.userId).endSession(auth.sessionId);
		logSecurity('sign-out', { account: auth.userId });
	}
	const gone: string[] = [];
	for (const next of waiting) {
		if (all === true) {
			await end(env, next);
			logSecurity('sign-out', { account: next.userId });
		} else {
			const answer = await use(env, url, next, gone);
			if (answer) return answer;
		}
		gone.push(clearWaiting(next.userId));
	}
	return json(await sessionInfo(env, url, undefined), 200, setCookies([clearActive, ...gone]));
}

export async function handleDeviceAccounts(
	request: Request,
	env: Env,
	url: URL,
	auth: SignedIn | undefined
): Promise<Response | undefined> {
	const route = `${request.method} ${url.pathname}`;
	if (route === 'GET /api/auth/accounts') return list(request, env, url, auth);
	const asked = request.method === 'GET' && parseDevicePicturePath(url.pathname);
	if (asked) return waitingPicture(request, env, asked);
	if (route === 'POST /api/auth/switch') return switchTo(request, env, url, auth);
	if (route === 'POST /api/auth/sign-out') return signOut(request, env, url, auth);
	return undefined;
}
