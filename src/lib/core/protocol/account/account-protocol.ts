/**
 * The accounts API shared by the browser and the Worker (`worker/account/`).
 *
 * Plain TypeScript that imports only types: the Worker compiles this file too. Design and storage
 * choice: 07-accounts-and-multi-device.md §2.1. Nothing private ever goes in a URL or query
 * string (Worker logs keep query strings); sign-in links carry their token in the URL hash,
 * which never reaches the server.
 */
import type { ModeratorState } from '#lib/core/protocol/admin/moderator-protocol.ts';
import type { TeamRole } from '#lib/core/protocol/admin/team-protocol.ts';
import type { GivenPlan, WaitingGift } from '#lib/core/payments/given-plan.ts';
import type { WaitingPromo } from '#lib/core/promo/rewards.ts';
import type { ProfileLook } from '#lib/core/profile/look.ts';
import type { AccountNotice, Suspension } from './notices.ts';

/** Sign-in codes are this many digits. */
export const CODE_LENGTH = 6;
/** How long a sign-in code or link works. */
export const CODE_TTL_MS = 10 * 60 * 1000;
/** Wrong codes allowed before the code stops working. */
export const MAX_CODE_ATTEMPTS = 5;
/** Codes one email address can be sent per hour. */
export const MAX_CODES_PER_HOUR = 5;
/**
 * Wrong codes one email address can be given in a day; after that no typed code works for it
 * until a day has passed. The link in the email and the password still do, so its owner gets in.
 */
export const MAX_WRONG_CODES_PER_DAY = 10;
/**
 * How long signing in, or confirming it's you, lets a device change what the account rests on:
 * its email, password and API keys, or deleting it (Trevor, 2026-12-22).
 */
export const CONFIRMED_MS = 10 * 60 * 1000;
/** How long a code of the second step counts before a deletion or a restore asks for another. */
export const STEP_FRESH_MS = 10 * 60 * 1000;
/** A session ends after this long unused. */
export const SESSION_IDLE_MS = 180 * 24 * 60 * 60 * 1000;
/** However much it is used, a session ends this long after signing in (Trevor, 2026-12-23: "A year"). */
export const MAX_SESSION_MS = 365 * 24 * 60 * 60 * 1000;
/** Without "Keep me signed in", a session ends when the browser closes, or after this long unused. */
export const SHORT_SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
/** Passwords are at least this long; no other rules (NIST SP 800-63B §3.1.1.2). */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;
/** Wrong passwords allowed for one address per hour before it must wait or use a code. */
export const MAX_PASSWORD_FAILURES = 10;
/**
 * Which Terms and privacy policy people accept (Trevor, 2026-10-18). Only a label: any new value
 * asks every account to accept again, at its next sign-in or when the app next opens signed in
 * (`AccountUser.policyDue`), and no page shows it. The day a page shows is `POLICY_CHANGED` (policy-dates.ts), set with every change to its words.
 */
export const PRIVACY_VERSION = '2027-02-05';
/**
 * Name of the HttpOnly session cookie. A browser takes a `__Secure-` name only over https and
 * with `Secure` set, so nothing on a plain connection can plant one.
 */
export const SESSION_COOKIE = '__Secure-session';

/** Accounts one device can hold at once (Trevor, 2026-12-23). */
export const MAX_DEVICE_ACCOUNTS = 5;
/**
 * The account a page thinks it is in, sent with its requests: the browser may have switched to
 * another in a different tab since, and the server then answers as if signed out.
 */
export const ACCOUNT_HEADER = 'X-Account';
/** The BroadcastChannel that tells the app's tabs another account came into use here. */
export const ACCOUNT_CHANNEL = 'account-in-use';

/**
 * Kinds of documents kept in a profile; every kind of data people make gets one (Trevor,
 * 2026-12-18: "account sync should sync everything"; scripts/lib/stored-keys.ts says which holds what). `feedback` is players' feedback on a game the account told, one
 * document per game, which only the room writes (Trevor, 2026-11-16). `game-file` is a game,
 * game mode or special rule made or added on any device. `game` is one saved game, ended ones
 * included, with what the device kept beside it; `record` is a campaign, a set of towns or the
 * History record of a game played without a board. `library-item` is one of the other things a
 * Library holds, such as a character or an info token; `profile` is one of a person's own
 * choices, such as their Profile or language; `notes` is a player's notebook for one script.
 * `media` is a picture, art pack, sound pack or background, whose bytes are a file of their own
 * (account-files.ts).
 */
export const DOC_KINDS = [
	'script',
	'library-labels',
	'collection',
	'settings',
	'feedback',
	'game-file',
	'game',
	'record',
	'library-item',
	'profile',
	'notes',
	'media'
] as const;
export type DocKind = (typeof DOC_KINDS)[number];
/**
 * A profile document's body as JSON text, in characters: the largest script Import takes, and a
 * game played with it (Trevor, 2026-12-31: "Sync needs to match limit for mb"). At 3 bytes a
 * character it still fits in one value of the account's database, which holds 8 MB.
 */
export const MAX_DOC_BYTES = 2_500_000;
/** What a request says about its documents besides their bodies. */
export const REQUEST_ROOM = 20_000;
/** Documents per kind in one profile, but for the kinds in `MAX_DOCS_OF`. */
const MAX_DOCS_PER_KIND = 500;
/** Kinds that grow with every game played, and the one that holds several kinds of item. */
const MAX_DOCS_OF: Partial<Record<DocKind, number>> = {
	game: 2000,
	record: 2000,
	'library-item': 2000
};
/** How many documents of `kind` one profile holds. */
export const maxDocs = (kind: DocKind): number => MAX_DOCS_OF[kind] ?? MAX_DOCS_PER_KIND;
const DOC_ID = /^[\w-]{1,64}$/;

/**
 * How email can be sent where this build runs:
 * - `email`: a real sender is set up;
 * - `preview`: no email is sent; the code is shown on screen and written to the Worker log
 *   (Previews and local runs only);
 * - `unavailable`: sign-in is switched off until a sender is set up (production today).
 */
export type EmailDelivery = 'email' | 'preview' | 'unavailable';

/**
 * The signed-in user. `id` is the account's own random id and never changes; everything
 * stored for the account hangs off it, so `email` and `username` can change at any time.
 */
export interface AccountUser {
	id: string;
	email: string;
	/** Unique across accounts (ignoring case); null until the user picks one. */
	username: string | null;
	/** The profile icon: an official character's id, or null for the default icon. */
	icon: string | null;
	/** Whether the account has a password; without one, it signs in with emailed codes. */
	hasPassword: boolean;
	/** Said they are 18 or over, which some features need (core/ages.ts, `PUT /api/account/adult`). */
	adult: boolean;
	/** When they said so. */
	adultAt: number | null;
	createdAt: number;
	/** An admin suspended it, and it isn't over (notices.ts). */
	suspended?: Suspension;
	/** The Pro an admin, a group or a friend gave it, while it lasts. */
	given?: GivenPlan;
	/**
	 * The friend whose plan it is on, named as in `given`. Also there while its own Pro or a gift
	 * comes first, so it can always leave.
	 */
	onPlan?: { from: string };
	/** A friend's gift of Pro that starts when its other Pro ends. */
	gift?: WaitingGift;
	/** Pro from a code that starts later. */
	codePro?: WaitingPromo;
	/** The words codes let it show by its name (core/profile/plan-mark.ts), the newest first. */
	marks?: string[];
	/** What admins decided that the person hasn't read yet. */
	notices?: AccountNotice[];
	/** The Terms and privacy policy (`PRIVACY_VERSION`) it has yet to accept. */
	policyDue?: string;
}

/** `POST /api/account/email/start` body: the new address, which is sent a code. */
export interface ChangeEmailStartRequest {
	email: string;
}
/** `POST /api/account/email/verify` body: the new address and the code sent to it. */
export interface ChangeEmailVerifyRequest {
	email: string;
	code: string;
}
/** `PUT`: accepts the Terms and privacy policy again, with this body, once they changed. */
export const ACCEPT_POLICY_API = '/api/account/privacy';
export interface AcceptPolicyRequest {
	/** The `policyDue` accepted; any but the current one leaves the account as it was. */
	acceptPrivacy: string;
}
/** `PUT /api/account/icon` body: a character id, or null for the default icon. */
export interface SetIconRequest {
	icon: string | null;
}
/**
 * `PUT /api/account/adult` body: the person says they are 18 or over, asked once, the first
 * time they use something that needs it (core/ages.ts; Trevor, 2026-12-22: "13 for accounts, 18
 * for public games"), or takes that back. Being 13 or over is part of accepting the privacy policy.
 */
export interface SetAdultRequest {
	adult: boolean;
}
/** `GET`: how much players have rated this account as a Storyteller (`RatingProgress`). */
export const STORYTELLER_RATING_API = '/api/account/storyteller-rating';
/** `PUT /api/account/username` body. */
export interface SetUsernameRequest {
	username: string;
}
/** Answer to a change of email or username: the user as now stored. */
export interface UserResponse {
	user: AccountUser;
}

/** Usernames are this long. */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;

export interface SessionInfo {
	user: AccountUser | null;
	delivery: EmailDelivery;
	/** Whether this session has admin rights: an admin can open the reports inbox. */
	admin?: boolean;
	/** The account's role, kept apart from its plan; absent off the team. */
	role?: TeamRole;
	/** Whether the account has Pro now. */
	pro?: boolean;
	/** On a moderator's account only: whether it may start. */
	moderator?: ModeratorState;
	/** On an admin's account only: they have yet to say they are 18 or over and agree to the rules. */
	agrees?: boolean;
	/** On an admin's or a moderator's account only. */
	secondStep?: SecondStep;
	/** Other accounts signed in on this device; only when asked who is signed in. */
	others?: number;
}

/** One account signed in on this device. */
export interface DeviceAccount {
	id: string;
	email: string;
	username: string | null;
	icon: string | null;
	/** The one in use; the others wait. */
	inUse: boolean;
	admin: boolean;
	pro: boolean;
	/** How its Profile looks; absent for the one in use, whose Profile is on this device. */
	look?: Pick<ProfileLook, 'avatar' | 'frame' | 'picture' | 'flags'>;
}

/** The picture of a waiting account, `GET`; `rev` changes with the picture. */
export const devicePictureApi = (id: string, rev: number) =>
	`/api/auth/accounts/picture/${encodeURIComponent(id)}/${rev}`;
export function parseDevicePicturePath(path: string): { id: string; rev: number } | undefined {
	const match = /^\/api\/auth\/accounts\/picture\/([\w-]{1,100})\/(\d{1,12})$/.exec(path);
	return match ? { id: match[1], rev: Number(match[2]) } : undefined;
}

/** `GET /api/auth/accounts` answer, the one in use first. */
export interface DeviceAccounts {
	accounts: DeviceAccount[];
}

/** `POST /api/auth/sign-out` body: a waiting account, every one, or neither for the one in use. */
export interface SignOutRequest {
	id?: string;
	all?: boolean;
}

/** What an admin still has to do on this device for its rights: `done` is nothing. */
export type SecondStep = 'set-up' | 'enter' | 'done';

/** `POST /api/account/second-step/start` answer: the key, and the link its QR code holds. */
export interface SecondStepKey {
	key: string;
	link: string;
}
/**
 * `POST /api/account/second-step/finish` and `/enter` body. A backup code works for `enter` too.
 */
export interface SecondStepRequest {
	code: string;
}
/** `finish` answers with the backup codes, shown once. */
export interface SecondStepSetUp {
	codes: string[];
}
/** A 403 that wants the second step entered first. */
export interface SecondStepRequired {
	error: string;
	secondStep: true;
}
export function isSecondStepRequired(body: unknown): body is SecondStepRequired {
	return (body as Partial<SecondStepRequired> | undefined)?.secondStep === true;
}

/** A 403 to a session that passed its second step, but not lately enough for what it asked. */
export interface CodeRequired {
	error: string;
	code: true;
}
export function isCodeRequired(body: unknown): body is CodeRequired {
	return (body as Partial<CodeRequired> | undefined)?.code === true;
}

/** `POST /api/auth/start` body. */
export interface StartRequest {
	email: string;
	/**
	 * What the account this code makes is to be called (Trevor, 2026-12-22: "a username at
	 * sign-up"); refused with a 409 when it is taken, before anything is sent.
	 */
	username?: string;
}
/** `POST /api/auth/start` answer. `preview` is only set when `delivery` is `preview`. */
/**
 * `POST /api/auth/lookup` answer: whether the typed email has an account, and whether that
 * account has a password, so sign-in can show "Create your account" or the ways back in
 * (Trevor, 2026-12-18: "a single button for an email, you click next, and it tells you to
 * register or gives you login options"). It does say which addresses have accounts; the
 * per-network-address limit on sign-in starts covers it too.
 */
export interface LookupResponse {
	account: boolean;
	password: boolean;
}

export interface StartResponse {
	delivery: EmailDelivery;
	/** `link` only for an address with an account: a new one is made by its code alone. */
	preview?: { code: string; link?: string };
}

/**
 * `POST /api/auth/verify` body: the typed code, or the token from a sign-in link. A
 * new account needs a `password` too (Trevor, 2026-12-23: "so password is always available
 * for login"); an account already there keeps its own. `remember` false makes a session that
 * ends with the browser.
 */
export type VerifyRequest = ({ code: string } | { token: string }) & {
	email: string;
	password?: string;
	remember?: boolean;
	/** The PRIVACY_VERSION the user accepted, when they were asked to. */
	acceptPrivacy?: string;
};

/** `POST /api/auth/password` body: signing in with a password. */
export interface PasswordSignInRequest {
	email: string;
	password: string;
	remember?: boolean;
	acceptPrivacy?: string;
}

/**
 * The 403 answer to a sign-in that needs the privacy policy accepted first: a new account,
 * or one that accepted an older version. The code or link still works, so the same request
 * is sent again with `acceptPrivacy`.
 */
export interface PrivacyRequired {
	error: string;
	privacy: { version: string; creating: boolean };
}

export function isConfirmRequired(body: unknown): body is ConfirmRequired {
	return typeof body === 'object' && body !== null && 'confirm' in body && body.confirm === true;
}

export function isPrivacyRequired(body: unknown): body is PrivacyRequired {
	const privacy = (body as Partial<PrivacyRequired> | null)?.privacy;
	return (
		typeof privacy === 'object' &&
		privacy !== null &&
		typeof privacy.version === 'string' &&
		typeof privacy.creating === 'boolean'
	);
}

/** `PUT /api/account/password` body. */
export interface SetPasswordRequest {
	password: string;
}

/** One device signed in to the account. */
export interface DeviceSession {
	id: string;
	device: string;
	createdAt: number;
	lastSeenAt: number;
	current: boolean;
	/** Where it was last used, roughly: Cloudflare's guess from the IP, which is never stored. */
	city?: string;
	/** ISO 3166-1 alpha-2, as Cloudflare gives it. */
	country?: string;
}

/** A request's approximate place, as stored for the signed-in devices list. */
export interface DevicePlace {
	city?: string;
	country?: string;
}

/**
 * The approximate place from a Worker request's `cf` object (city and country only; the IP
 * itself is never kept). Undefined when Cloudflare gave neither, as in local development.
 */
export function readPlace(cf: unknown): DevicePlace | undefined {
	if (typeof cf !== 'object' || cf === null) return undefined;
	const { city, country } = cf as Record<string, unknown>;
	const place: DevicePlace = {};
	if (typeof city === 'string' && city.trim()) place.city = city.trim().slice(0, 60);
	if (typeof country === 'string' && /^[A-Z][A-Z0-9]$/.test(country)) place.country = country;
	return place.city || place.country ? place : undefined;
}

/** A stored profile document. `body` is absent once deleted (a tombstone). */
export interface ProfileDoc<T = unknown> {
	id: string;
	kind: DocKind;
	rev: number;
	updatedAt: number;
	deleted: boolean;
	body?: T;
}

/**
 * `PUT /api/account/docs/<kind>/<id>` body. `baseRev` is the revision the device last saw
 * (0 for a new document); the server refuses the write with 409 and its own copy when
 * another device saved in between (07 §3).
 */
export interface PutDocRequest {
	baseRev: number;
	body?: unknown;
	deleted?: boolean;
}

/** One change a device sends in a sync: a new body, or a delete (as in `PutDocRequest`). */
export interface SyncChange {
	kind: DocKind;
	id: string;
	baseRev: number;
	body?: unknown;
	deleted?: boolean;
}

/**
 * `POST /api/account/sync`: the device's queued changes, and the change counter it last saw
 * (0 the first time). One request pushes and pulls, so it costs one Durable Object call.
 */
export interface SyncRequest {
	since: number;
	changes: SyncChange[];
	/** The kinds this device syncs; others aren't sent back. */
	kinds: DocKind[];
}

/** What happened to one pushed change. `doc` is the saved copy, or the server's on a conflict. */
export type SyncResult =
	| { kind: DocKind; id: string; status: 'saved' | 'conflict'; doc: ProfileDoc }
	| { kind: DocKind; id: string; status: 'too-large' | 'too-many' };

export interface SyncResponse {
	results: SyncResult[];
	/** Documents of `kinds` changed after `since`, oldest change first. */
	changes: ProfileDoc[];
	/** The counter to send as `since` next time. */
	cursor: number;
	/** More changes are waiting: ask again with `cursor`. */
	more: boolean;
}

/** Changes in one sync request; a device with more sends them in several. */
export const MAX_SYNC_CHANGES = 50;
/** Rough cap on the JSON in one sync request or response, below Workers' message limits. */
export const MAX_SYNC_BYTES = 4_000_000;

/** A sync request as sent, or undefined when it isn't one. */
export function parseSyncRequest(input: unknown): SyncRequest | undefined {
	if (typeof input !== 'object' || input === null) return undefined;
	const { since, changes, kinds } = input as Record<string, unknown>;
	if (typeof since !== 'number' || !Number.isInteger(since) || since < 0) return undefined;
	if (!Array.isArray(changes) || changes.length > MAX_SYNC_CHANGES) return undefined;
	if (!Array.isArray(kinds) || !kinds.every((k) => typeof k === 'string' && isDocKind(k))) {
		return undefined;
	}
	const parsed: SyncChange[] = [];
	for (const change of changes as unknown[]) {
		if (typeof change !== 'object' || change === null) return undefined;
		const { kind, id, baseRev, body, deleted } = change as Record<string, unknown>;
		if (typeof kind !== 'string' || !isDocKind(kind)) return undefined;
		if (typeof id !== 'string' || !isDocId(id)) return undefined;
		if (typeof baseRev !== 'number' || !Number.isInteger(baseRev) || baseRev < 0) return undefined;
		if (deleted === true) parsed.push({ kind, id, baseRev, deleted: true });
		else if (body !== undefined) parsed.push({ kind, id, baseRev, body });
		else return undefined;
	}
	return { since, changes: parsed, kinds: [...new Set(kinds as DocKind[])] };
}

/** 403: the device must confirm it's them (`ConfirmRequest`), then may ask again. */
export interface ConfirmRequired extends ApiError {
	confirm: true;
}
/** `POST /api/account/confirm`: the password, or a code from `/api/account/confirm/start`. */
export type ConfirmRequest = { password: string } | { code: string };

export interface ApiError {
	error: string;
}

/** 422: what was written has a word the app stops (core/words), `stopped` as it was written. */
export interface WordRefusal extends ApiError {
	stopped: string;
}

export function isDocKind(value: string): value is DocKind {
	return (DOC_KINDS as readonly string[]).includes(value);
}

export function isDocId(value: string): boolean {
	return DOC_ID.test(value);
}

/**
 * A profile icon as sent: a character id (lower-case letters, digits and underscores, as
 * TPI's ids are), or null to clear it. Undefined when it is neither.
 */
export function normaliseIcon(input: unknown): string | null | undefined {
	if (input === null) return null;
	return typeof input === 'string' && /^[a-z0-9_]{1,40}$/.test(input) ? input : undefined;
}

/** A password as typed: kept exactly, but it must be PASSWORD_MIN to PASSWORD_MAX long. */
export function checkPassword(input: unknown): string | undefined {
	if (typeof input !== 'string') return undefined;
	const length = [...input].length;
	return length >= PASSWORD_MIN && length <= PASSWORD_MAX ? input : undefined;
}

/**
 * An email address as typed, trimmed, keeping its capitals for showing and sending (Trevor,
 * 2026-10-18). Undefined when `normaliseEmail` wouldn't accept it.
 */
export function cleanEmail(input: unknown): string | undefined {
	if (typeof input !== 'string' || !normaliseEmail(input)) return undefined;
	return input.trim();
}

/**
 * Email addresses are compared trimmed and lower-cased. Undefined when it doesn't look like
 * an address (one @, something on both sides, a dot in the domain, no spaces, ≤ 254 chars).
 */
export function normaliseEmail(input: unknown): string | undefined {
	if (typeof input !== 'string') return undefined;
	const email = input.trim().toLowerCase();
	if (email.length > 254) return undefined;
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined;
}

/**
 * A username as typed, trimmed. Plain letters A-Z, digits, `_`, `-` and `.`, between
 * USERNAME_MIN and USERNAME_MAX long, so no two names can look alike in different scripts.
 * Undefined when it isn't one.
 */
export function normaliseUsername(input: unknown): string | undefined {
	if (typeof input !== 'string') return undefined;
	const name = input.trim();
	if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) return undefined;
	return /^[A-Za-z0-9_.-]+$/.test(name) ? name : undefined;
}

/** Usernames are unique ignoring case: the key a name is claimed by. */
export function usernameKey(name: string): string {
	return name.toLowerCase();
}

/** A sign-in code as typed: digits only, spaces and dashes ignored. */
export function normaliseCode(input: unknown): string | undefined {
	if (typeof input !== 'string') return undefined;
	const code = input.replace(/[\s-]/g, '');
	return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code) ? code : undefined;
}

/** The sign-in link's hash, `#signin=<token>&email=<address>`. */
export function signInHash(email: string, token: string): string {
	return `#signin=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
}

/** Reads a sign-in link's hash. Undefined when the hash isn't one. */
export function readSignInHash(hash: string): { email: string; token: string } | undefined {
	const params = new URLSearchParams(hash.replace(/^#/, ''));
	const token = params.get('signin');
	const email = normaliseEmail(params.get('email'));
	return token && email && /^[\w-]{20,100}$/.test(token) ? { email, token } : undefined;
}

/** A short device name from a User-Agent, for the signed-in devices list. */
export function describeDevice(userAgent: string | null): string {
	const ua = userAgent ?? '';
	const os = /iPhone/.test(ua)
		? 'iPhone'
		: /iPad/.test(ua)
			? 'iPad'
			: /Android/.test(ua)
				? 'Android'
				: /Mac OS X/.test(ua)
					? 'Mac'
					: /Windows/.test(ua)
						? 'Windows'
						: /Linux/.test(ua)
							? 'Linux'
							: '';
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /Firefox\//.test(ua)
			? 'Firefox'
			: /Chrome\//.test(ua)
				? 'Chrome'
				: /Safari\//.test(ua)
					? 'Safari'
					: '';
	return [browser, os].filter(Boolean).join(' on ') || 'Unknown device';
}
