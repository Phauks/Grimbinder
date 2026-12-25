/**
 * The sign-ins a browser holds. The account in use is in `SESSION_COOKIE`, sent to all of `/api`;
 * each other account added on the device waits in a cookie of its own, named by its ID and sent
 * only to `/api/auth`, so nothing else on the server ever sees it. All are HttpOnly: page scripts
 * read none of them.
 */
import {
	isLegacyAccountId,
	isWordAccountId
} from '../../src/lib/core/protocol/account/account-id.ts';
import {
	SESSION_COOKIE,
	SESSION_IDLE_MS
} from '../../src/lib/core/protocol/account/account-protocol.ts';

const WAITING_PREFIX = `${SESSION_COOKIE}-`;

export interface SessionValue {
	userId: string;
	secret: string;
	/** `<account id>.<secret>`, as the cookie holds it. */
	value: string;
}

function parse(value: string | undefined): SessionValue | undefined {
	// Ids have no dots.
	const match = value && /^([a-z0-9-]{1,80})\.([\w-]{20,100})$/.exec(value);
	if (!match || !(isWordAccountId(match[1]) || isLegacyAccountId(match[1]))) return undefined;
	return { userId: match[1], secret: match[2], value: match[0] };
}

function cookies(request: Request): [name: string, value: string][] {
	return (request.headers.get('Cookie') ?? '').split(';').map((part) => {
		const [name, ...rest] = part.trim().split('=');
		return [name, rest.join('=')];
	});
}

const find = (request: Request, wanted: string) =>
	cookies(request).find(([name]) => name === wanted)?.[1];

/** Whether the browser sent a cookie for an account in use, readable or not. */
export const hasActive = (request: Request): boolean => find(request, SESSION_COOKIE) !== undefined;

/** The sign-in in use. */
export const activeSession = (request: Request): SessionValue | undefined =>
	parse(find(request, SESSION_COOKIE));

/** The other accounts' sign-ins, the one added first leading. Empty outside `/api/auth`. */
export function waitingSessions(request: Request): SessionValue[] {
	return cookies(request).flatMap(([name, value]) => {
		const session = name.startsWith(WAITING_PREFIX) ? parse(value) : undefined;
		return session && name === WAITING_PREFIX + session.userId ? [session] : [];
	});
}

/** Without `maxAgeSeconds` the cookie ends when the browser closes. */
function cookie(name: string, value: string, path: string, maxAgeSeconds?: number): string {
	const age = maxAgeSeconds === undefined ? '' : `; Max-Age=${maxAgeSeconds}`;
	return `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Lax${age}`;
}

/** Long-lived with "Remember me", else gone with the browser. */
const age = (remember: boolean) => (remember ? Math.floor(SESSION_IDLE_MS / 1000) : undefined);

export const activeCookie = (value: string, remember: boolean): string =>
	cookie(SESSION_COOKIE, value, '/api', age(remember));

export const clearActive = cookie(SESSION_COOKIE, '', '/api', 0);

export const waitingCookie = ({ userId, value }: SessionValue, remember: boolean): string =>
	cookie(WAITING_PREFIX + userId, value, '/api/auth', age(remember));

export const clearWaiting = (userId: string): string =>
	cookie(WAITING_PREFIX + userId, '', '/api/auth', 0);

/** Headers that set each of these cookies. */
export const setCookies = (values: string[]): [string, string][] =>
	values.map((value) => ['Set-Cookie', value]);
