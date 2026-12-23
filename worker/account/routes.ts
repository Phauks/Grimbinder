/**
 * `/api/auth/*` (sign in and out) and `/api/account/*` (the signed-in user's profile).
 *
 * Sessions are an HttpOnly cookie scoped to `/api`, so page scripts never see the token.
 * Every request that changes something must come from our own pages (`Origin` check) with a
 * JSON body, which together stop other sites from sending them with the user's cookie.
 * Nothing private is read from the URL: codes, tokens and documents travel in bodies.
 */
import {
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
	SESSION_COOKIE,
	SESSION_IDLE_MS,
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
import { readAddresses } from '../../src/lib/features/account/key-addresses.ts';
import {
	changeEmailCode,
	emailChangedNotice,
	emailSender,
	signInEmail,
	type EmailEnv
} from './email.ts';
import { isLegacyAccountId, isWordAccountId } from '../../src/lib/features/account/account-id.ts';
import { isAdmin, type AdminsEnv } from '../admins.ts';
import { paysNow } from '../payments/providers.ts';
import { passwordHash } from './crypto.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import type { PaymentEnv } from '../payments/providers.ts';
import { deleteAccount, SUBSCRIPTION_KEPT } from './delete.ts';
import { accountExport } from './export.ts';
import { readCappedText } from '../../src/lib/core/sync/request-body.ts';
import { FILES_PATH, fileOfPath } from '../../src/lib/features/account/account-files.ts';
import { roomForFiles } from '../storage-room.ts';
import { exportAccount, handleFile, sameOriginFile } from './file-routes.ts';
import {
	hashPassword,
	emailStub,
	nameStub,
	userStub,
	type AccountEnv,
	type AccountUser,
	type Authenticated,
	type ChangeResult,
	type PutResult
} from './objects.ts';
import { claimUsername } from './usernames.ts';

export type Env = AccountEnv &
	EmailEnv &
	AdminsEnv &
	PaymentEnv &
	FriendsEnv & { AUTH_STARTS?: RateLimit; AUTH_PASSWORDS?: RateLimit };

/** The same answer for an unknown address, an account with no password and a wrong one. */
const WRONG_PASSWORD = 'That email and password do not match. Check them, or sign in with a code.';
const USERNAME_RULE = `A username is ${USERNAME_MIN} to ${USERNAME_MAX} letters A-Z, digits, dots, dashes or underscores.`;
const USERNAME_TAKEN = 'That username is taken.';
const PASSWORD_RULE = `A password is ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`;

function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
	return Response.json(body, {
		status,
		headers: { 'Cache-Control': 'no-store', ...headers }
	});
}

function fail(status: number, error: string): Response {
	return json({ error } satisfies ApiError, status);
}

/** Without `maxAgeSeconds` the cookie ends when the browser closes. */
function sessionCookie(value: string, maxAgeSeconds?: number): string {
	const age = maxAgeSeconds === undefined ? '' : `; Max-Age=${maxAgeSeconds}`;
	return `${SESSION_COOKIE}=${value}; Path=/api; HttpOnly; Secure; SameSite=Lax${age}`;
}

/** A signed-in session's cookie: long-lived with "Remember me", else gone with the browser. */
function signedInCookie(value: string, remember: boolean): string {
	return sessionCookie(value, remember ? Math.floor(SESSION_IDLE_MS / 1000) : undefined);
}

const clearCookie = sessionCookie('', 0);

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

/** What the account is, beside its details: an admin or not, with Pro or not. */
async function accountType(
	env: Env,
	url: URL,
	userId: string,
	email: string
): Promise<Pick<SessionInfo, 'admin' | 'pro'>> {
	const [admin, pro] = await Promise.all([
		isAdmin(env, url, email),
		paysNow(env, url, userStub(env, userId))
	]);
	return { admin, pro };
}

/** Starts a session for `userId` and answers with the signed-in user and its cookie. */
async function signIn(
	request: Request,
	env: Env,
	url: URL,
	userId: string,
	remember: boolean,
	now: number
): Promise<Response> {
	const user = userStub(env, userId);
	const cookie = await user.createSession(
		describeDevice(request.headers.get('User-Agent')),
		now,
		remember,
		readPlace(request.cf)
	);
	const signedIn = await user.authenticate(cookie.split('.')[1], now);
	const type = signedIn ? await accountType(env, url, userId, signedIn.user.email) : {};
	return json(
		{
			user: signedIn?.user ?? null,
			delivery: emailSender(env, url).delivery,
			...type
		} satisfies SessionInfo,
		200,
		{ 'Set-Cookie': signedInCookie(cookie, remember) }
	);
}

function readCookie(request: Request): string | undefined {
	for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
		const [name, ...rest] = part.trim().split('=');
		if (name === SESSION_COOKIE) return rest.join('=');
	}
	return undefined;
}

/** The signed-in user for this request, if any. The `getUser(request)` port from 07 §7. */
export async function getUser(
	request: Request,
	env: AccountEnv
): Promise<(Authenticated & { userId: string }) | undefined> {
	const cookie = readCookie(request);
	// `<account id>.<secret>`; ids have no dots.
	const match = cookie && /^([a-z0-9-]{1,80})\.([\w-]{20,100})$/.exec(cookie);
	if (!match || !(isWordAccountId(match[1]) || isLegacyAccountId(match[1]))) return undefined;
	let stub: DurableObjectStub<AccountUser>;
	try {
		stub = userStub(env, match[1]);
	} catch {
		return undefined;
	}
	const found = await stub.authenticate(match[2], Date.now(), readPlace(request.cf));
	return found && { ...found, userId: match[1] };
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
		if (!keyed || !key) return fail(401, 'This key is not valid.');
		return json({
			account: { id: keyed.requester.userId, username: keyed.requester.user.username },
			key
		} satisfies KeySelfResponse);
	}
	const docs = /^\/api\/account\/docs\/([a-z-]+)(?:\/([^/]+))?$/.exec(url.pathname);
	const kind = docs?.[1] ?? '';
	const part = isDocKind(kind) ? LIBRARY_PARTS[kind] : undefined;
	if (!docs || !part || !isDocKind(kind)) return fail(403, 'An API key cannot do this.');
	const writing = request.method !== 'GET';
	const need = partScope('library', part, writing ? 'write' : 'read');
	const requester = await getRequester(request, env, need);
	if (!requester) {
		return fail(
			401,
			writing
				? 'This key is not valid, or cannot change this part of the Library.'
				: 'This key is not valid, or cannot read this part of the Library.'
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
	'An API key needs a name, at least one permission, an end after its start, and addresses written as ranges.';

/** `/api/account/keys`: a signed-in session only, never a key. */
async function handleKeys(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	path: string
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
		if (!made) return fail(409, 'You have as many API keys as you can. Revoke one first.');
		return json(made satisfies CreateKeyResponse);
	}
	const one = /^\/api\/account\/keys\/([\w-]{1,32})(\/revoke)?$/.exec(path);
	if (one && one[2] && method === 'POST') {
		return (await user.revokeKey(one[1])) ? json({ ok: true }) : fail(404, 'No such key.');
	}
	if (one && !one[2] && method === 'PUT') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const changed = await user.updateKey(one[1], asked, now);
		return changed ? json({ info: changed }) : fail(404, 'No such key.');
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
		return fail(503, 'Signing in is not available yet on this site.');
	}
	// Per network address, on top of the per-email limit in AccountEmail.
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await env.AUTH_STARTS.limit({ key: caller })).success) {
		return fail(429, 'Too many sign-in attempts. Wait a minute and try again.');
	}
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	const username = normaliseUsername(body?.username);
	if (body?.username !== undefined && !username) return fail(400, USERNAME_RULE);
	if (username && !(await nameStub(env, usernameKey(username)).isFree())) {
		return fail(409, USERNAME_TAKEN);
	}
	const result = await emailStub(env, email).start(Date.now(), username);
	if (!result.ok) {
		return fail(429, 'Too many codes for this address. Wait an hour and try again.');
	}
	const link = `${url.origin}/account${signInHash(email, result.token)}`;
	try {
		await sender.send(signInEmail(email, result.code, link));
	} catch (e) {
		console.error('Sign-in email failed', e);
		return fail(502, 'The sign-in email could not be sent. Try again later.');
	}
	const response: StartResponse =
		sender.delivery === 'preview'
			? { delivery: 'preview', preview: { code: result.code, link } }
			: { delivery: sender.delivery };
	return json(response);
}

/**
 * `POST /api/auth/lookup`: whether an email has an account and a password (`LookupResponse`).
 * Limited per network address with the code requests, so addresses can't be tried in bulk.
 */
async function lookup(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in is not available yet on this site.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await env.AUTH_STARTS.limit({ key: caller })).success) {
		return fail(429, 'Too many sign-in attempts. Wait a minute and try again.');
	}
	const email = cleanEmail((await readBody(request))?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	const userId = await emailStub(env, email).ownerId();
	const password = userId ? await userStub(env, userId).hasPassword() : false;
	return json({ account: userId !== undefined, password } satisfies LookupResponse);
}

async function verify(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in is not available yet on this site.');
	}
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	const code = normaliseCode(body?.code);
	const password = body?.password === undefined ? undefined : checkPassword(body.password);
	if (body?.password !== undefined && !password) return fail(400, PASSWORD_RULE);
	const token =
		typeof body?.token === 'string' && /^[\w-]{20,100}$/.test(body.token) ? body.token : undefined;
	if (!email || (!code && !token)) return fail(400, 'Enter the code from the email.');
	const now = Date.now();
	const result = await emailStub(env, email).verify(
		email,
		code ? { code } : { token: token! },
		now,
		acceptedPrivacy(body)
	);
	if (!result.ok && result.reason === 'privacy') return privacyRequired(result.creating);
	if (!result.ok) {
		const message = {
			expired: 'This code has expired. Send a new one.',
			wrong: 'That code is not right. Check the email and try again.',
			'too-many': 'Too many wrong codes. Send a new one.'
		}[result.reason];
		return fail(result.reason === 'wrong' ? 401 : 410, message);
	}
	if (password) {
		const user = userStub(env, result.userId);
		await user.setPasswordHash(await hashPassword(password), now);
		// A new password ends sessions elsewhere, as when it is changed in Account settings.
		if (!result.created) await user.endAllSessions();
	}
	// Someone else may have taken it since the code was sent: the account starts without one.
	if (result.created && result.username) {
		await claimUsername(env, result.userId, result.username, null);
	}
	return signIn(request, env, url, result.userId, body?.remember !== false, now);
}

/**
 * `POST /api/auth/password`: signs in with email and password. Limited per network address
 * and per email; every failure gives the same answer (which addresses have accounts is
 * `lookup`'s to say, under its own limit).
 */
async function passwordSignIn(request: Request, env: Env, url: URL): Promise<Response> {
	if (emailSender(env, url).delivery === 'unavailable') {
		return fail(503, 'Signing in is not available yet on this site.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_PASSWORDS && !(await env.AUTH_PASSWORDS.limit({ key: caller })).success) {
		return fail(429, 'Too many sign-in attempts. Wait a minute and try again.');
	}
	const body = await readBody(request);
	const email = normaliseEmail(body?.email);
	const password = typeof body?.password === 'string' ? body.password : '';
	if (!email || !password) return fail(400, 'Enter your email and password.');
	const now = Date.now();
	const record = emailStub(env, email);
	const { limited, userId } = await record.passwordOwner(now);
	if (limited) {
		return fail(429, 'Too many wrong passwords for this address. Sign in with a code instead.');
	}
	const matches = userId
		? await userStub(env, userId).checkPassword(password)
		: // Hashed anyway, so an unknown address takes as long to answer as a wrong password.
			(await passwordHash(password, 'no-account'), false);
	if (!userId || !matches) {
		await record.passwordFailed(now);
		return fail(401, WRONG_PASSWORD);
	}
	const user = userStub(env, userId);
	const accepted = acceptedPrivacy(body);
	if (accepted) await user.acceptPrivacy(accepted, now);
	else if ((await user.privacyVersion()) !== PRIVACY_VERSION) return privacyRequired(false);
	return signIn(request, env, url, userId, body?.remember !== false, now);
}

/** `PUT /api/account/password`: sets or replaces the password, signing out other devices. */
async function setPassword(
	request: Request,
	env: Env,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const password = checkPassword((await readBody(request))?.password);
	if (!password) return fail(400, PASSWORD_RULE);
	const user = userStub(env, auth.userId);
	const changed = await user.setPasswordHash(await hashPassword(password), Date.now());
	await user.endOtherSessions(auth.sessionId);
	return json({ user: changed! } satisfies UserResponse);
}

/** `POST /api/account/email/start`: sends a code to the new address. */
async function startEmailChange(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const sender = emailSender(env, url);
	if (sender.delivery === 'unavailable') {
		return fail(503, 'Email is not available yet on this site.');
	}
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.AUTH_STARTS && !(await env.AUTH_STARTS.limit({ key: caller })).success) {
		return fail(429, 'Too many codes asked for. Wait a minute and try again.');
	}
	const email = cleanEmail((await readBody(request))?.email);
	if (!email) return fail(400, 'Enter a valid email address.');
	if (email === auth.user.email) return fail(400, 'That is already your email address.');
	const result = await emailStub(env, email).startChange(auth.userId, Date.now());
	if (!result.ok) {
		return fail(429, 'Too many codes for this address. Wait an hour and try again.');
	}
	try {
		await sender.send(changeEmailCode(email, result.code));
	} catch (e) {
		console.error('Change-email code failed', e);
		return fail(502, 'The email could not be sent. Try again later.');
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
async function verifyEmailChange(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const body = await readBody(request);
	const email = cleanEmail(body?.email);
	const code = normaliseCode(body?.code);
	if (!email || !code) return fail(400, 'Enter the code from the email.');
	const result = (await emailStub(env, email).confirmChange(
		auth.userId,
		code,
		Date.now()
	)) as ChangeResult;
	if (!result.ok) {
		const message = {
			expired: 'This code has expired. Send a new one.',
			wrong: 'That code is not right. Check the email and try again.',
			'too-many': 'Too many wrong codes. Send a new one.',
			taken: 'That address already has an account. Delete that account first to use it here.'
		}[result.reason];
		return fail(result.reason === 'wrong' ? 401 : result.reason === 'taken' ? 409 : 410, message);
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
	return json({ user: changed.user! } satisfies UserResponse);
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
		const type = auth ? await accountType(env, url, auth.userId, auth.user.email) : {};
		return json(
			{
				user: auth?.user ?? null,
				delivery: emailSender(env, url).delivery,
				...type
			} satisfies SessionInfo,
			200,
			// A live session's cookie is renewed, so it ends after 180 days unused (not 180 days
			// after signing in), matching the server; a cookie for an ended session is removed.
			auth
				? { 'Set-Cookie': signedInCookie(readCookie(request)!, auth.remember) }
				: readCookie(request)
					? { 'Set-Cookie': clearCookie }
					: {}
		);
	}
	if (path === '/api/auth/sign-out' && method === 'POST') {
		if (auth) {
			await userStub(env, auth.userId).endSession(auth.sessionId);
		}
		return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
	}

	if (!auth) return fail(401, 'Sign in first.');
	const user = userStub(env, auth.userId);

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
	if (path === '/api/account/sessions' && method === 'GET') {
		return json({ sessions: await user.sessions(auth.sessionId) });
	}
	const session = /^\/api\/account\/sessions\/([\w-]{1,32})$/.exec(path);
	if (session && method === 'DELETE') {
		await user.endSession(session[1]);
		return json({ ok: true });
	}
	if (path === '/api/account/sessions/others' && method === 'POST') {
		await user.endOtherSessions(auth.sessionId);
		return json({ ok: true });
	}
	const keys = await handleKeys(request, user, path);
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
		return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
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
