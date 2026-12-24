/**
 * `/api/auth/*` (sign in and out) and `/api/account/*` (the signed-in user's profile).
 *
 * Sessions are an HttpOnly cookie scoped to `/api`, so page scripts never see the token.
 * Every request that changes something must come from our own pages (`Origin` check) with a
 * JSON body, which together stop other sites from sending them with the user's cookie.
 * Nothing private is read from the URL: codes, tokens and documents travel in bodies.
 */
import {
	ACCOUNT_HEADER,
	describeDevice,
	readPlace,
	isDocId,
	isDocKind,
	parseSyncRequest,
	MAX_SYNC_BYTES,
	normaliseCode,
	checkPassword,
	cleanEmail,
	normaliseEmail,
	normaliseIcon,
	normaliseUsername,
	PASSWORD_MAX,
	PASSWORD_MIN,
	PRIVACY_VERSION,
	STORYTELLER_RATING_API,
	signInHash,
	type AccountUser as AccountUserProfile,
	type ApiError,
	type DocKind,
	type PrivacyRequired,
	type PutDocRequest,
	type LookupResponse,
	type SessionInfo,
	type SyncResponse,
	type StartResponse,
	type UserResponse,
	usernameKey,
	USERNAME_MAX,
	USERNAME_MIN
} from '../../src/lib/features/account/account-protocol.ts';
import { NOTICE_SEEN_API } from '../../src/lib/features/account/notices.ts';
import {
	bearerKey,
	KEY_SELF_API,
	LIBRARY_PARTS,
	parseKey,
	partScope,
	readItems,
	readKeyName,
	readKeyTimes,
	readScopes,
	scopesAllow,
	type CreateKeyResponse,
	type KeyRequest,
	type KeyScope,
	type KeySelfResponse,
	type KeysResponse
} from '../../src/lib/features/account/account-keys.ts';
import type { RatingProgress } from '../../src/lib/core/feedback/index.ts';
import { readAddresses } from '../../src/lib/features/account/key-addresses.ts';
import { emailSender, signInEmail, signUpEmail, type EmailEnv } from './email.ts';
import { accountType } from './account-type.ts';
import type { AdminsEnv } from '../admins.ts';
import { passwordHash } from './crypto.ts';
import { isLeaked, isPersonal } from './password-check.ts';
import type { LiveGameIndex } from '../live-games.ts';
import { allowed, type LimitsEnv } from '../rate-limits.ts';
import { logSecurity } from '../security-log.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import type { PaymentEnv } from '../payments/providers.ts';
import { deleteAccount, SUBSCRIPTION_KEPT } from './delete.ts';
import { accountExport } from './export.ts';
import { readCappedText } from '../../src/lib/core/sync/request-body.ts';
import { FILES_PATH, fileOfPath } from '../../src/lib/features/account/account-files.ts';
import { roomForFiles } from '../storage-room.ts';
import { codeRefused, handleConfirm } from './confirm-routes.ts';
import {
	activeCookie,
	activeSession,
	clearActive,
	hasActive,
	setCookies,
	waitingSessions
} from './cookies.ts';
import { cookiesForSignIn, handleDeviceAccounts, noRoomForAccount } from './device-accounts.ts';
import { startEmailChange, verifyEmailChange } from './email-change-routes.ts';
import { exportAccount, handleFile, sameOriginFile } from './file-routes.ts';
import {
	hashPassword,
	emailStub,
	nameStub,
	userStub,
	type AccountEnv,
	type AccountUser,
	type Authenticated,
	type PutResult
} from './objects.ts';
import { claimUsername } from './usernames.ts';

export type Env = AccountEnv &
	EmailEnv &
	AdminsEnv &
	PaymentEnv &
	LimitsEnv &
	FriendsEnv & {
		AUTH_STARTS?: RateLimit;
		AUTH_PASSWORDS?: RateLimit;
		/** "off" only in tests: leaked passwords aren't asked about (index.ts). */
		OTHER_SITES?: string;
		/** Call recordings (room-record.ts): an account's own go when it is deleted. */
		RECORDINGS?: R2Bucket;
		/** Where each account's game alert is (game-alerts.ts), for its export and deletion. */
		LIVE_GAMES: DurableObjectNamespace<LiveGameIndex>;
	};

/** The same answer for an unknown address, an account with no password and a wrong one. */
const WRONG_PASSWORD = 'That email and password don’t match. Check them, or sign in with a code.';
const USERNAME_RULE = `A username is ${USERNAME_MIN} to ${USERNAME_MAX} letters A-Z, digits, dots, dashes or underscores.`;
const USERNAME_TAKEN = 'That username is taken.';
const PASSWORD_RULE = `A password is ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`;
/** For an app from before sign-up asked for one: a refreshed one has the field. */
const PASSWORD_NEEDED =
	'A new account needs a password. Refresh the app if it does not ask for one.';

/** Why this password can't be set, for the person typing it; undefined when it can. */
async function passwordProblem(
	env: Env,
	password: string,
	email: string,
	username?: string | null
): Promise<string | undefined> {
	if (isPersonal(password, [email, email.split('@')[0], username])) {
		return 'That password is too similar to your name, your email or the name of the app. Pick another one.';
	}
	if (env.OTHER_SITES !== 'off' && (await isLeaked(password))) {
		return 'That password has leaked from another site, so it’s easy to guess. Pick another one.';
	}
	return undefined;
}

export function json(body: unknown, status = 200, init: HeadersInit = {}): Response {
	const headers = new Headers(init);
	headers.set('Cache-Control', 'no-store');
	return Response.json(body, { status, headers });
}

export function fail(status: number, error: string): Response {
	return json({ error } satisfies ApiError, status);
}

/** The record for an address. Addresses are looked up lower-cased, so case never splits one. */

/** The policy version the request accepted: only the current one counts. */
function acceptedPrivacy(body: Record<string, unknown> | undefined): string | undefined {
	return body?.acceptPrivacy === PRIVACY_VERSION ? PRIVACY_VERSION : undefined;
}

/** Signing in waits for the privacy policy to be accepted (Trevor, 2026-10-18). */
function privacyRequired(creating: boolean): Response {
	return json(
		{
			error: 'Accept the privacy policy to continue.',
			privacy: { version: PRIVACY_VERSION, creating }
		} satisfies PrivacyRequired,
		403
	);
}

/** Starts a session for `userId` and answers with the signed-in user and its cookie. */
async function signIn(
	request: Request,
	env: Env,
	url: URL,
	userId: string,
	remember: boolean,
	now: number,
	by: 'code' | 'link' | 'password'
): Promise<Response> {
	const user = userStub(env, userId);
	const before = await getUser(request, env);
	const cookie = await user.createSession(
		describeDevice(request.headers.get('User-Agent')),
		now,
		remember,
		readPlace(request.cf)
	);
	const signedIn = await user.authenticate(cookie.split('.')[1], now);
	const cookies = await cookiesForSignIn(request, env, before, { userId, value: cookie, remember });
	logSecurity('sign-in', { account: userId, by });
	return json(
		await sessionInfo(env, url, signedIn && { ...signedIn, userId }),
		200,
		setCookies(cookies)
	);
}

/** Who is signed in, as the app is told. */
export async function sessionInfo(
	env: Env,
	url: URL,
	auth: (Authenticated & { userId: string }) | undefined
): Promise<SessionInfo> {
	return {
		user: auth?.user ?? null,
		delivery: emailSender(env, url).delivery,
		...(auth && (await accountType(env, url, auth.userId, auth)))
	};
}

/**
 * The signed-in user for this request, if any. The `getUser(request)` port from 07 §7. A page
 * still on another account than the browser is in now (switched in another tab) is nobody, so
 * one account's things are never saved to the other.
 */
export async function getUser(
	request: Request,
	env: AccountEnv
): Promise<(Authenticated & { userId: string }) | undefined> {
	const session = activeSession(request);
	if (!session) return undefined;
	const url = new URL(request.url);
	// Signing in, switching and signing out are about the device's cookies, whoever the page shows:
	// taking its account for none here would lose the sign-in that is in use.
	const expected = url.pathname.startsWith('/api/auth/')
		? null
		: (request.headers.get(ACCOUNT_HEADER) ?? url.searchParams.get('as'));
	if (expected !== null && expected !== session.userId) return undefined;
	let stub: DurableObjectStub<AccountUser>;
	try {
		stub = userStub(env, session.userId);
	} catch {
		return undefined;
	}
	const found = await stub.authenticate(session.secret, Date.now(), readPlace(request.cf));
	return found && { ...found, userId: session.userId };
}

/** Whether the request carries an account key (`Authorization: Bearer`), not a session. */
export function isKeyRequest(request: Request): boolean {
	return request.headers.has('Authorization');
}

/** Who sent a request, and how: a signed-in session, or an API key. */
export type Requester = {
	userId: string;
	user: AccountUserProfile;
	via: 'session' | 'key';
	/** What the request may do: 'all' for a session, the key's own scopes for a key. */
	scopes: readonly KeyScope[] | 'all';
	/** The Workshop items a key is limited to; null for all of them (and for a session). */
	workshopItems: readonly string[] | null;
};

/**
 * Whether the requester may do `need`, a part's scope such as 'workshop.items:write'. For the
 * Workshop's routes, which use it once they take API keys.
 * @public
 */
export function requesterMay(requester: Requester, need: KeyScope): boolean {
	return requester.scopes === 'all' || scopesAllow(requester.scopes, need);
}

/**
 * Whether the requester reaches the Workshop item `id` (a key may be limited to some): the
 * Workshop's own items list and its new versions.
 */
export function requesterMayItem(requester: Requester, id: string): boolean {
	return requester.workshopItems === null || requester.workshopItems.includes(id);
}

/**
 * Who may do `need` with this request, a part's scope such as 'workshop.items:write': the
 * signed-in user, or the account of an API key whose scopes allow it (account-keys.ts). A
 * request with a key is judged by the key alone, even if it also has a session cookie.
 *
 * A key comes in a header that other sites' pages can't send on a user's behalf, so a key
 * request needs no `Origin`; callers still check `sameOriginJson` for session requests that
 * change something (`isKeyRequest` tells them apart).
 */
export async function getRequester(
	request: Request,
	env: AccountEnv,
	need: KeyScope
): Promise<Requester | undefined> {
	if (!isKeyRequest(request)) {
		const auth = await getUser(request, env);
		return (
			auth && {
				userId: auth.userId,
				user: auth.user,
				via: 'session',
				scopes: 'all',
				workshopItems: null
			}
		);
	}
	const keyed = await keyRequester(request, env);
	const scopes = keyed?.requester.scopes;
	return keyed && scopes !== 'all' && scopes && scopesAllow(scopes, need)
		? keyed.requester
		: undefined;
}

/** The account and key of a request's valid API key, whatever it may do; else undefined. */
async function keyRequester(
	request: Request,
	env: AccountEnv
): Promise<
	{ requester: Requester; keyId: string; stub: DurableObjectStub<AccountUser> } | undefined
> {
	const parts = parseKey(bearerKey(request.headers.get('Authorization')) ?? '');
	if (!parts) return undefined;
	let stub: DurableObjectStub<AccountUser>;
	try {
		stub = userStub(env, parts.accountId);
	} catch {
		return undefined;
	}
	const found = await stub.checkKey(
		parts.keyId,
		parts.secret,
		Date.now(),
		request.headers.get('CF-Connecting-IP')
	);
	if (!found) return undefined;
	return {
		keyId: parts.keyId,
		stub,
		requester: {
			userId: parts.accountId,
			user: found.user,
			via: 'key',
			scopes: found.scopes,
			workshopItems: found.items
		}
	};
}

/**
 * What a key may do under `/api/account`: read the Library's documents (`library.<part>:read`),
 * or change them (`library.<part>:write`).
 */
async function handleKeyRequest(request: Request, env: Env): Promise<Response> {
	const url = new URL(request.url);
	// A key may always ask about itself: its account's id and username, and its own settings.
	// Never the email address or the account's other keys (Trevor, 2026-12-23).
	if (url.pathname === KEY_SELF_API) {
		if (request.method !== 'GET') return fail(405, 'Method not allowed');
		const keyed = await keyRequester(request, env);
		const key = keyed && (await keyed.stub.keyInfo(keyed.keyId, Date.now()));
		if (!keyed || !key) return fail(401, 'This key isn’t valid.');
		return json({
			account: { id: keyed.requester.userId, username: keyed.requester.user.username },
			key
		} satisfies KeySelfResponse);
	}
	const docs = /^\/api\/account\/docs\/([a-z-]+)(?:\/([^/]+))?$/.exec(url.pathname);
	const kind = docs?.[1] ?? '';
	const part = isDocKind(kind) ? LIBRARY_PARTS[kind] : undefined;
	if (!docs || !part || !isDocKind(kind)) return fail(403, 'An API key can’t do this.');
	const writing = request.method !== 'GET';
	const need = partScope('library', part, writing ? 'write' : 'read');
	const requester = await getRequester(request, env, need);
	if (!requester) {
		return fail(
			401,
			writing
				? 'This key isn’t valid, or can’t change this part of the Library.'
				: 'This key isn’t valid, or can’t read this part of the Library.'
		);
	}
	// Write includes read, so a writer may have the server's copy back after a clash.
	return handleDocs(request, userStub(env, requester.userId), kind, docs[2]);
}

/** `GET /api/account/docs/<kind>` and `PUT /api/account/docs/<kind>/<id>`. */
async function handleDocs(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	kind: DocKind,
	id: string | undefined
): Promise<Response> {
	const method = request.method;
	if (!id && method === 'GET') return json({ docs: await user.listDocs(kind) });
	if (id && method === 'PUT') {
		if (!isDocId(id)) return fail(400, 'Bad document id.');
		const body = (await readBody(request)) as Partial<PutDocRequest> | undefined;
		const baseRev = body?.baseRev;
		if (!body || typeof baseRev !== 'number' || !Number.isInteger(baseRev) || baseRev < 0) {
			return fail(400, 'Bad document.');
		}
		const deleted = body.deleted === true;
		if (!deleted && body.body === undefined) return fail(400, 'Bad document.');
		// Workers RPC typing can't express `unknown` bodies, so the union is restated here.
		const result = (await user.putDoc(
			kind,
			id,
			baseRev,
			body.body,
			deleted,
			Date.now()
		)) as unknown as PutResult;
		if (result.ok || result.reason === 'conflict') return json(result.doc, result.ok ? 200 : 409);
		return fail(
			413,
			result.reason === 'too-large' ? 'This is too large to save.' : 'Your profile is full.'
		);
	}
	return fail(404, 'Not found');
}

/** A key as sent: undefined when any part of it can't be. */
function readKeyRequest(
	body: Record<string, unknown> | undefined,
	now: number
): KeyRequest | undefined {
	const name = readKeyName(body?.name);
	const scopes = readScopes(body?.scopes);
	const items = readItems(body?.items === undefined ? null : body.items);
	const addresses = readAddresses(body?.addresses);
	const times = readKeyTimes(body?.startsAt ?? null, body?.expiresAt ?? null, now);
	if (!name || !scopes || items === undefined || addresses === undefined || !times) {
		return undefined;
	}
	return { name, scopes, items, addresses, ...times };
}

const BAD_KEY =
	'An API key needs a name, at least one permission, an end date after its start date, and any addresses written as ranges.';

/** `/api/account/keys`: a signed-in session only, never a key. */
async function handleKeys(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	path: string,
	account: string
): Promise<Response | undefined> {
	const method = request.method;
	const now = Date.now();
	if (path === '/api/account/keys' && method === 'GET') {
		return json({ keys: await user.listKeys(now) } satisfies KeysResponse);
	}
	if (path === '/api/account/keys' && method === 'POST') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const made = await user.createKey(asked, now);
		if (!made) return fail(409, 'You can’t have any more API keys. Revoke one first.');
		logSecurity('key-made', { account, key: made.info.id });
		return json(made satisfies CreateKeyResponse);
	}
	const one = /^\/api\/account\/keys\/([\w-]{1,32})(\/revoke)?$/.exec(path);
	if (one && one[2] && method === 'POST') {
		if (!(await user.revokeKey(one[1]))) return fail(404, 'No such key.');
		logSecurity('key-revoked', { account, key: one[1] });
		return json({ ok: true });
	}
	if (one && !one[2] && method === 'PUT') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const changed = await user.updateKey(one[1], asked, now);
		if (!changed) return fail(404, 'No such key.');
		logSecurity('key-changed', { account, key: one[1] });
		return json({ info: changed });
	}
	return undefined;
}

/** Changes must come from our own pages, with a JSON body. */
export function sameOriginJson(request: Request, url: URL): boolean {
	if (request.headers.get('Origin') !== url.origin) return false;
	return (request.headers.get('Content-Type') ?? '').startsWith('application/json');
}

export async function readBody(
	request: Request,
	maxLength = 1_100_000
): Promise<Record<string, unknown> | undefined> {
	// A character is at most 3 bytes of UTF-8, so a body over that is refused unread (W9).
	const text = await readCappedText(request, maxLength * 3);
	if (text === undefined || text.length > maxLength) return undefined;
	try {
		const body: unknown = JSON.parse(text || '{}');
		return typeof body === 'object' && body !== null && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: undefined;
	} catch {
		return undefined;
	}
}

async function start(request: Request, env: Env, url: URL): Promise<Response> {
	const sender = emailSender(env, url);
	if (sender.delivery === 'unavailable') {
		return fail(503, 'Signing in isn’t available on this site yet.');
	}
	// Per network address, on top of the per-email limit in AccountEmail.
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await allowed(env, env.AUTH_STARTS, caller))) {
		return fail(429, 'Too many sign-in attempts. Wait a minute, then try again.');
	}
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	const username = normaliseUsername(body?.username);
	if (body?.username !== undefined && !username) return fail(400, USERNAME_RULE);
	if (username && !(await nameStub(env, usernameKey(username)).isFree())) {
		return fail(409, USERNAME_TAKEN);
	}
	// Checked here so it can still be changed, and not kept: the code brings it again. Kept with
	// the code, whoever asked for one for somebody else's address would have picked its password.
	if (username) {
		if (body?.password === undefined) return fail(400, PASSWORD_NEEDED);
		const password = checkPassword(body.password);
		if (!password) return fail(400, PASSWORD_RULE);
		const problem = await passwordProblem(env, password, email, username);
		if (problem) return fail(400, problem);
	}
	const address = emailStub(env, email);
	const known = (await address.ownerId()) !== undefined;
	const result = await address.start(Date.now(), username);
	if (!result.ok) {
		return fail(429, 'We’ve sent too many codes to this address. Wait an hour, then try again.');
	}
	const link = `${url.origin}/account${signInHash(email, result.token)}`;
	try {
		await sender.send(
			known ? signInEmail(email, result.code, link) : signUpEmail(email, result.code)
		);
	} catch (e) {
		console.error('Sign-in email failed', e);
		return fail(502, 'We couldn’t send the sign-in email. Try again later.');
	}
	const response: StartResponse =
		sender.delivery === 'preview'
			? { delivery: 'preview', preview: { code: result.code, ...(known && { link }) } }
			: { delivery: sender.delivery };
	return json(response);
}

/**
 * `POST /api/auth/lookup`: whether an email has an account and a password (`LookupResponse`).
 * Limited per network address with the code requests, so addresses can't be tried in bulk.
 */
async function lookup(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in isn’t available on this site yet.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await allowed(env, env.AUTH_STARTS, caller))) {
		return fail(429, 'Too many sign-in attempts. Wait a minute, then try again.');
	}
	const email = cleanEmail((await readBody(request))?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	const userId = await emailStub(env, email).ownerId();
	const password = userId ? await userStub(env, userId).hasPassword() : false;
	return json({ account: userId !== undefined, password } satisfies LookupResponse);
}

async function verify(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in isn’t available on this site yet.');
	}
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	const full = noRoomForAccount(request, email && (await emailStub(env, email).ownerId()));
	if (full) return full;
	const code = normaliseCode(body?.code);
	const password = body?.password === undefined ? undefined : checkPassword(body.password);
	if (body?.password !== undefined && !password) return fail(400, PASSWORD_RULE);
	const token =
		typeof body?.token === 'string' && /^[\w-]{20,100}$/.test(body.token) ? body.token : undefined;
	if (!email || (!code && !token)) return fail(400, 'Enter the code from the email.');
	const problem = password && (await passwordProblem(env, password, email));
	if (problem) return fail(400, problem);
	const now = Date.now();
	const result = await emailStub(env, email).verify(
		email,
		code ? { code } : { token: token! },
		now,
		acceptedPrivacy(body),
		password !== undefined
	);
	if (!result.ok && result.reason === 'privacy') return privacyRequired(result.creating);
	if (!result.ok && result.reason === 'password') return fail(400, PASSWORD_NEEDED);
	if (!result.ok) {
		logSecurity('sign-in-refused', { by: code ? 'code' : 'link', reason: result.reason });
		return codeRefused(
			result.reason,
			// Only signing up brings a password, and its email has no link.
			password ? 'Try again tomorrow.' : 'Open the link in the email, or use your password.'
		);
	}
	// Only a new account's: one already there changes its password in Account settings.
	if (password && result.created) {
		await userStub(env, result.userId).setPasswordHash(await hashPassword(password), now);
	}
	// Someone else may have taken it since the code was sent: the account starts without one.
	if (result.created && result.username) {
		await claimUsername(env, result.userId, result.username, null);
	}
	const by = code ? 'code' : 'link';
	return signIn(request, env, url, result.userId, body?.remember !== false, now, by);
}

/**
 * `POST /api/auth/password`: signs in with email and password. Limited per network address
 * and per email; every failure gives the same answer (which addresses have accounts is
 * `lookup`'s to say, under its own limit).
 */
async function passwordSignIn(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in isn’t available on this site yet.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_PASSWORDS && !(await allowed(env, env.AUTH_PASSWORDS, caller))) {
		return fail(429, 'Too many sign-in attempts. Wait a minute, then try again.');
	}
	const body = await readBody(request);
	const email = normaliseEmail(body?.email);
	const full = noRoomForAccount(request, email && (await emailStub(env, email).ownerId()));
	if (full) return full;
	const password = typeof body?.password === 'string' ? body.password : '';
	if (!email || !password) return fail(400, 'Enter your email and password.');
	const now = Date.now();
	const record = emailStub(env, email);
	const { limited, userId } = await record.passwordOwner(now);
	if (limited) {
		logSecurity('sign-in-refused', { by: 'password', reason: 'limited' });
		return fail(
			429,
			'There have been too many wrong passwords for this address. Sign in with a code instead.'
		);
	}
	const matches = userId
		? await userStub(env, userId).checkPassword(password)
		: // Hashed anyway, so an unknown address takes as long to answer as a wrong password.
			(await passwordHash(password, 'no-account'), false);
	if (!userId || !matches) {
		await record.passwordFailed(now);
		// Not whether the address has an account, which the answer keeps to itself too.
		logSecurity('sign-in-refused', { by: 'password', reason: 'wrong' });
		return fail(401, WRONG_PASSWORD);
	}
	const user = userStub(env, userId);
	const accepted = acceptedPrivacy(body);
	if (accepted) await user.acceptPrivacy(accepted, now);
	else if ((await user.privacyVersion()) !== PRIVACY_VERSION) return privacyRequired(false);
	return signIn(request, env, url, userId, body?.remember !== false, now, 'password');
}

/** `PUT /api/account/password`: sets or replaces the password, signing out other devices. */
async function setPassword(
	request: Request,
	env: Env,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const password = checkPassword((await readBody(request))?.password);
	if (!password) return fail(400, PASSWORD_RULE);
	const problem = await passwordProblem(env, password, auth.user.email, auth.user.username);
	if (problem) return fail(400, problem);
	const user = userStub(env, auth.userId);
	const changed = await user.setPasswordHash(await hashPassword(password), Date.now());
	await user.endOtherSessions(auth.sessionId);
	logSecurity('password-changed', { account: auth.userId });
	return json({ user: changed! } satisfies UserResponse);
}

/** `PUT /api/account/username`. */
async function setUsername(
	request: Request,
	env: Env,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const name = normaliseUsername((await readBody(request))?.username);
	if (!name) return fail(400, USERNAME_RULE);
	const user = await claimUsername(env, auth.userId, name, auth.user.username);
	return user ? json({ user } satisfies UserResponse) : fail(409, USERNAME_TAKEN);
}

/** Handles `/api/auth/*` and `/api/account/*`. Undefined for any other path. */
export async function handleAccount(
	request: Request,
	env: Env,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	if (!path.startsWith('/api/auth/') && !path.startsWith('/api/account')) return undefined;
	// A key reaches the Library's documents and nothing else here: never sign-in, keys, the
	// email, username or password, or deleting the account.
	if (isKeyRequest(request)) return handleKeyRequest(request, env);
	const method = request.method;
	const file = fileOfPath(path);
	if (method !== 'GET' && !(file ? sameOriginFile(request, url) : sameOriginJson(request, url))) {
		return fail(403, 'This request must come from the app.');
	}

	if (path === '/api/auth/lookup' && method === 'POST') return lookup(request, env, url);
	if (path === '/api/auth/start' && method === 'POST') return start(request, env, url);
	if (path === '/api/auth/verify' && method === 'POST') return verify(request, env, url);
	if (path === '/api/auth/password' && method === 'POST') return passwordSignIn(request, env, url);

	const auth = await getUser(request, env);
	if (path === '/api/auth/session' && method === 'GET') {
		return json(
			{
				...(await sessionInfo(env, url, auth)),
				others: waitingSessions(request).length
			} satisfies SessionInfo,
			200,
			// A live session's cookie is renewed, so it ends after 180 days unused (not 180 days
			// after signing in), matching the server; a cookie for an ended session is removed.
			setCookies(
				auth
					? [activeCookie(activeSession(request)!.value, auth.remember)]
					: hasActive(request)
						? [clearActive]
						: []
			)
		);
	}
	const device = await handleDeviceAccounts(request, env, url, auth);
	if (device) return device;

	if (!auth) return fail(401, 'Sign in first.');
	const user = userStub(env, auth.userId);

	const confirming = await handleConfirm(request, env, url, auth);
	if (confirming) return confirming;
	if (path === '/api/account/email/start' && method === 'POST') {
		return startEmailChange(request, env, url, auth);
	}
	if (path === '/api/account/email/verify' && method === 'POST') {
		return verifyEmailChange(request, env, url, auth);
	}
	if (path === '/api/account/username' && method === 'PUT') return setUsername(request, env, auth);
	if (path === '/api/account/password' && method === 'PUT') return setPassword(request, env, auth);
	if (path === '/api/account/icon' && method === 'PUT') {
		const icon = normaliseIcon((await readBody(request))?.icon);
		if (icon === undefined) return fail(400, 'Bad icon.');
		return json({ user: (await user.setIcon(icon))! } satisfies UserResponse);
	}
	if (path === '/api/account/adult' && method === 'PUT') {
		const adult = (await readBody(request))?.adult;
		if (typeof adult !== 'boolean') return fail(400, 'Bad answer.');
		return json({ user: (await user.setAdult(adult, Date.now()))! } satisfies UserResponse);
	}
	if (path === NOTICE_SEEN_API && method === 'POST') {
		const id = (await readBody(request))?.id;
		if (typeof id !== 'number') return fail(400, 'Bad notice.');
		return json({ user: (await user.moderate({ seen: id }))! } satisfies UserResponse);
	}
	if (path === STORYTELLER_RATING_API && method === 'GET') {
		return json((await user.ratingProgress(Date.now())) satisfies RatingProgress);
	}
	if (path === '/api/account/sessions' && method === 'GET') {
		return json({ sessions: await user.sessions(auth.sessionId) });
	}
	const session = /^\/api\/account\/sessions\/([\w-]{1,32})$/.exec(path);
	if (session && method === 'DELETE') {
		await user.endSession(session[1]);
		logSecurity('sessions-ended', { account: auth.userId });
		return json({ ok: true });
	}
	if (path === '/api/account/sessions/others' && method === 'POST') {
		await user.endOtherSessions(auth.sessionId);
		logSecurity('sessions-ended', { account: auth.userId });
		return json({ ok: true });
	}
	const keys = await handleKeys(request, user, path, auth.userId);
	if (keys) return keys;
	if (path === '/api/account/export' && method === 'GET') {
		return exportAccount(user, await accountExport(env, auth.userId));
	}
	if (path.startsWith(FILES_PATH)) {
		return file
			? handleFile(request, user, file, () => roomForFiles(env, url, auth.userId))
			: fail(400, 'Bad file.');
	}
	if (path === '/api/account' && method === 'DELETE') {
		if (!(await deleteAccount(env, url, auth.userId))) return fail(502, SUBSCRIPTION_KEPT);
		logSecurity('account-deleted', { account: auth.userId });
		return json({ ok: true }, 200, { 'Set-Cookie': clearActive });
	}

	if (path === '/api/account/sync' && method === 'POST') {
		const body = await readBody(request, MAX_SYNC_BYTES);
		const sync = body && parseSyncRequest(body);
		if (!sync) return fail(400, 'Bad sync request.');
		// Workers RPC typing can't express `unknown` bodies, so the result is restated here.
		return json((await user.sync(sync, Date.now())) as unknown as SyncResponse);
	}

	const docs = /^\/api\/account\/docs\/([a-z-]+)(?:\/([^/]+))?$/.exec(path);
	if (docs) {
		if (!isDocKind(docs[1])) return fail(404, 'Not found');
		return handleDocs(request, user, docs[1], docs[2]);
	}
	return fail(404, 'Not found');
}
