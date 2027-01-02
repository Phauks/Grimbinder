/**
 * API keys: a key lets an app, a script or an AI agent act for the account without signing in
 * (Trevor, 2026-12-19: "Should be able to generate key to access account of app"). A key does
 * only what its scopes allow, and never manages the account itself: it can't make, change or
 * revoke keys, change the email, username or password, or delete the account. The server keeps
 * only a hash of each key's secret, so the key text is shown once, when it is made.
 *
 * Scopes are a category or one of its parts, each read or write apart (Trevor, 2026-12-19:
 * "Sub-parts... Allow allowing for categories", after Cloudflare's permission groups and
 * Google's API restrictions). A category scope covers every part, parts added later included.
 *
 * A key travels as `Authorization: Bearer <key>`, never in a URL.
 */
import { isLegacyAccountId, isWordAccountId } from './account-id.ts';
import type { DocKind } from './account-protocol.ts';

/** Every category and its parts, in the order the New API key dialog lists them. */
export const KEY_AREAS = {
	workshop: ['items', 'versions', 'pages', 'favourites', 'issues'],
	library: ['scripts', 'games', 'collections', 'labels', 'items', 'pictures'],
	profile: ['details', 'achievements'],
	settings: ['app', 'language', 'sounds', 'games'],
	scheduled: ['posted', 'going'],
	events: ['suggested'],
	friends: ['friends', 'requests', 'groups', 'profiles'],
	history: ['games', 'feedback'],
	admin: ['server', 'games', 'feedback']
} as const;
export type KeyArea = keyof typeof KEY_AREAS;
export type KeyPart<A extends KeyArea = KeyArea> = (typeof KEY_AREAS)[A][number];
export type KeyAccess = 'read' | 'write';

/**
 * `<category>:<access>` for the whole category, or `<category>.<part>:<access>` for one part:
 * - workshop.items: list your items, hidden ones too, and their numbers (read); publish a new one (write);
 * - workshop.versions: an item's versions (read); publish a new version, release a beta (write);
 * - workshop.pages: an item's page (read); change who it is shared with and its AI statement
 *   (write);
 * - workshop.favourites: your favourites (read); add and remove them (write);
 * - workshop.issues: issues on your items that not everyone can see (read); open, answer and close
 *   issues on any item you can open (write, `NAMED_ONLY_SCOPES`);
 * - scheduled.posted: the scheduled games you posted (read); post, change and cancel them (write);
 * - scheduled.going: those you're going to (read); say you're going, maybe or not (write). Either
 *   one's Read opens a game and a group's games (worker/schedule-keys.ts);
 * - events.suggested: events you suggested that no admin has looked at yet (read); suggest, change
 *   and take one back (write). A key never lets one in, not even an admin's;
 * - friends.friends: your friends' usernames (read); remove one (write);
 * - friends.requests: friend requests waiting, by username (read); ask, answer and cancel (write);
 * - friends.groups: your groups' names and codes (read);
 * - friends.profiles: anyone's public profile, by exact username (read, `keyedProfile`);
 * - history.games: the games you played in, without anyone's name (read);
 * - history.feedback: what players said of the games you ran, without their names (read);
 * - profile.*, settings.*: the account's own Profile and choices (`NAMED_DOCS`);
 * - library.*: the Library documents kept with the account (`LIBRARY_PARTS`);
 * - admin.*: what an admin key reaches (`isAdminKey`, worker/admin-keys.ts).
 */
export type KeyScope = {
	[A in KeyArea]: `${A}:${KeyAccess}` | `${A}.${KeyPart<A>}:${KeyAccess}`;
}[KeyArea];

/** Categories the server serves today; the dialog shows the others switched off. */
export const SERVED_AREAS: readonly KeyArea[] = [
	'workshop',
	'library',
	'profile',
	'settings',
	'scheduled',
	'events',
	'friends',
	'history',
	'admin'
];
/** Categories that can only be read. */
export const READ_ONLY_AREAS: readonly KeyArea[] = ['history'];

/** The Library part each account document kind belongs to; the others have none. */
export const LIBRARY_PARTS: Partial<Record<DocKind, KeyPart<'library'>>> = {
	script: 'scripts',
	'game-file': 'games',
	collection: 'collections',
	'library-labels': 'labels',
	// Game modes, special rules, packs, laurels, themes and every other kind kept as one item.
	'library-item': 'items',
	media: 'pictures'
};

/** A part of a category. */
export interface AreaPart {
	area: KeyArea;
	part: KeyPart;
}

/**
 * The kinds whose documents each have a part of their own, by document id. `profile` also holds
 * choices that people find in Settings (features/player/profile-sync.svelte.ts).
 */
export const NAMED_DOCS: Partial<Record<DocKind, Readonly<Record<string, AreaPart>>>> = {
	settings: { settings: { area: 'settings', part: 'app' } },
	profile: {
		player: { area: 'profile', part: 'details' },
		achievements: { area: 'profile', part: 'achievements' },
		revealed: { area: 'profile', part: 'achievements' },
		language: { area: 'settings', part: 'language' },
		sounds: { area: 'settings', part: 'sounds' },
		favourites: { area: 'settings', part: 'games' }
	}
};

/** The part an account document belongs to; undefined for one no key reaches. */
export function docPart(kind: DocKind, id: string): AreaPart | undefined {
	const named = NAMED_DOCS[kind];
	if (named) return Object.hasOwn(named, id) ? named[id] : undefined;
	const part = LIBRARY_PARTS[kind];
	return part && { area: 'library', part };
}

/** Days a new key works unless its end is changed; a key may also never end. */
export const DEFAULT_KEY_DAYS = 90;

/** Keys one account may have at once. */
export const MAX_KEYS = 10;
/** A key's name, which says what uses it. */
export const KEY_NAME_MAX = 40;
/** Address ranges one key may be limited to (key-addresses.ts). */
export const MAX_KEY_ADDRESSES = 20;
/** Workshop items one key may be limited to. */
export const MAX_KEY_ITEMS = 100;

/** Starts every key, so it is easy to spot in a file or a log. */
export const KEY_PREFIX = 'key';

const KEY_ID = /^[\w-]{12}$/;
const KEY_SECRET = /^[\w-]{43}$/;
const ITEM_ID = /^[a-z0-9]{10}$/;

/** A key as the API keys page lists it. The secret is never sent again. */
export interface AccountKey {
	/** Also in the key's text, so the page can show it to tell keys apart. */
	id: string;
	name: string;
	scopes: KeyScope[];
	/** The Workshop items the key reaches; null for all of them, new ones included. */
	items: string[] | null;
	createdAt: number;
	/** When it starts working; null for as soon as it is made. */
	startsAt: number | null;
	/** When it stops working; null for a key that never ends. */
	expiresAt: number | null;
	/** The addresses (CIDR ranges, key-addresses.ts) it works from; null for any. */
	addresses: string[] | null;
	/** To the hour; null until first used. */
	lastUsedAt: number | null;
}

/**
 * `POST /api/account/keys` and `PUT /api/account/keys/<id>` body: everything about a key but
 * its text, which an edit never changes.
 */
export interface KeyRequest {
	name: string;
	scopes: KeyScope[];
	items: string[] | null;
	startsAt: number | null;
	expiresAt: number | null;
	addresses: string[] | null;
}
/** `POST /api/account/keys` answer: the only time `key` is sent. */
export interface CreateKeyResponse {
	key: string;
	info: AccountKey;
}
/**
 * `GET /api/account/key` with a key: which account it is on and its own settings, so a script
 * can check its key. Never the email address or other keys.
 */
export const KEY_SELF_API = '/api/account/key';
export interface KeySelfResponse {
	account: { id: string; username: string | null };
	key: AccountKey;
}
/** `GET /api/account/keys` answer. */
export interface KeysResponse {
	keys: AccountKey[];
}

/** The parts of a key's text: `key.<account id>.<key id>.<secret>`. */
export interface KeyParts {
	accountId: string;
	keyId: string;
	secret: string;
}

export function keyText({ accountId, keyId, secret }: KeyParts): string {
	return `${KEY_PREFIX}.${accountId}.${keyId}.${secret}`;
}

/** A key's parts, or undefined when the text can't be one. */
export function parseKey(text: string): KeyParts | undefined {
	const parts = text.trim().split('.');
	if (parts.length !== 4 || parts[0] !== KEY_PREFIX) return undefined;
	const [, accountId, keyId, secret] = parts;
	if (!(isWordAccountId(accountId) || isLegacyAccountId(accountId))) return undefined;
	if (!KEY_ID.test(keyId) || !KEY_SECRET.test(secret)) return undefined;
	return { accountId, keyId, secret };
}

/** The key in an `Authorization: Bearer` header, or undefined when there is none. */
export function bearerKey(header: string | null): string | undefined {
	const match = header && /^Bearer\s+(\S+)\s*$/i.exec(header);
	return match ? match[1] : undefined;
}

export function areaScope(area: KeyArea, access: KeyAccess): KeyScope {
	return `${area}:${access}` as KeyScope;
}

export function partScope<A extends KeyArea>(
	area: A,
	part: KeyPart<A>,
	access: KeyAccess
): KeyScope {
	return `${area}.${part}:${access}` as KeyScope;
}

/** Scopes of a served category that no key may have; their switches show off. */
export const UNSERVED_SCOPES: readonly KeyScope[] = [
	// These hold what other people said or are called, so each part is chosen by name (Trevor,
	// 2026-12-26: "Allow users to decide if they want it") and none comes with the category.
	'friends:read',
	'friends:write',
	'friends.groups:write',
	'friends.profiles:write',
	'history:read',
	// Each part is granted by name, so a part added later never opens to a key made before it.
	'admin:read',
	'admin:write',
	'admin.server:write',
	'admin.games:write'
];

/** Days an admin key works unless its end is changed, and the most it may. */
export const ADMIN_KEY_DAYS = 30;
export const MAX_ADMIN_KEY_DAYS = 90;

/** Whether any of a key's scopes is the admin category's. */
export const isAdminKey = (scopes: readonly KeyScope[]): boolean =>
	scopes.some((scope) => scope.startsWith('admin'));

/**
 * Whether an admin key may be made as asked (Trevor, 2026-12-24): it reaches nothing but the
 * admin category, and always ends. The dialog's end is the close of its last day, so a day more
 * (and an hour, where the clocks go back).
 */
export function adminKeyAllowed({ scopes, items, expiresAt }: KeyRequest, now: number): boolean {
	return (
		scopes.every((scope) => scope.startsWith('admin.')) &&
		items === null &&
		expiresAt !== null &&
		expiresAt <= now + ((MAX_ADMIN_KEY_DAYS + 1) * 24 + 1) * 60 * 60 * 1000
	);
}

/**
 * What no category brings, even one granted whole: a key that had all of Workshop before these
 * existed never starts posting words under its account's name (2027-01-01).
 */
const NAMED_ONLY_SCOPES: readonly KeyScope[] = ['workshop.issues:write'];

/** Whether a part's scope is granted by its own name alone, never by its category. */
export const isNamedOnly = (scope: KeyScope): boolean => NAMED_ONLY_SCOPES.includes(scope);

/** Every scope a key may be given today, in dialog order. */
export const GRANTABLE_SCOPES: readonly KeyScope[] = SERVED_AREAS.flatMap((area) => {
	const accesses: KeyAccess[] = READ_ONLY_AREAS.includes(area) ? ['read'] : ['read', 'write'];
	return accesses
		.flatMap((access) => [
			areaScope(area, access),
			...KEY_AREAS[area].map((part) => partScope(area, part as KeyPart, access))
		])
		.filter((scope) => !UNSERVED_SCOPES.includes(scope));
});

/**
 * Whether `scopes` allow `need` (a part's scope): it is there, or its whole category is and covers
 * it. Write includes read, so a key can always see what it changes.
 */
export function scopesAllow(scopes: readonly KeyScope[], need: KeyScope): boolean {
	const match = /^([a-z]+)(\.[a-z]+)?:(read|write)$/.exec(need);
	if (!match) return false;
	if (isNamedOnly(need)) return scopes.includes(need);
	const [, area, part = '', access] = match;
	const accesses = access === 'read' ? ['read', 'write'] : ['write'];
	return accesses.some(
		(a) =>
			scopes.includes(`${area}${part}:${a}` as KeyScope) ||
			scopes.includes(`${area}:${a}` as KeyScope)
	);
}

/** A key's scopes as sent: at least one grantable scope, each once, in dialog order. */
export function readScopes(value: unknown): KeyScope[] | undefined {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	if (!value.every((scope) => (GRANTABLE_SCOPES as readonly unknown[]).includes(scope))) {
		return undefined;
	}
	return GRANTABLE_SCOPES.filter((scope) => value.includes(scope));
}

/** Stored scopes back to a list; any no longer grantable are dropped. */
export function storedScopes(text: string): KeyScope[] {
	const stored = text.split(',');
	return GRANTABLE_SCOPES.filter((scope) => stored.includes(scope));
}

/** A key's Workshop items as sent: null for all, or Workshop item ids, each once. */
export function readItems(value: unknown): string[] | null | undefined {
	if (value === null) return null;
	if (!Array.isArray(value) || value.length === 0 || value.length > MAX_KEY_ITEMS) {
		return undefined;
	}
	if (!value.every((id) => typeof id === 'string' && ITEM_ID.test(id))) return undefined;
	return [...new Set(value as string[])];
}

/** A key's name as sent, trimmed; undefined when empty or too long. */
export function readKeyName(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const name = value.trim().replace(/\s+/g, ' ');
	return name.length > 0 && name.length <= KEY_NAME_MAX ? name : undefined;
}

/**
 * A key's start and end as sent: each null or a time, the end after both now and the start.
 * Undefined when they can't be.
 */
export function readKeyTimes(
	startsAt: unknown,
	expiresAt: unknown,
	now: number
): { startsAt: number | null; expiresAt: number | null } | undefined {
	const time = (value: unknown) =>
		value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
	if (!time(startsAt) || !time(expiresAt)) return undefined;
	const start = startsAt as number | null;
	const end = expiresAt as number | null;
	if (end !== null && (end <= now || (start !== null && end <= start))) return undefined;
	return { startsAt: start, expiresAt: end };
}
