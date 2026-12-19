/**
 * Account keys: a key lets an app, a script or an AI agent act for the account without
 * signing in (Trevor, 2026-12-19: "Should be able to generate key to access account of app").
 * A key does only what its scopes allow, and never manages the account itself: it can't make
 * or revoke keys, change the email, username or password, or delete the account. The server
 * keeps only a hash of each key's secret, so the key text is shown once, when it is made.
 *
 * A key travels as `Authorization: Bearer <key>`, never in a URL.
 */
import { isLegacyAccountId, isWordAccountId } from './account-id.ts';
import { DOC_KINDS, type DocKind } from './account-protocol.ts';

/**
 * What a key may do; reading and writing are apart (Trevor, 2026-12-19: "differences for read
 * and write access separately"):
 * - `workshop-read`: list the account's own Workshop items, hidden ones too;
 * - `workshop-write`: publish the account's Workshop items and their new versions;
 * - `library-read`: read the Library kept with the account (`LIBRARY_DOC_KINDS`);
 * - `library-write`: add, change and delete in that Library.
 */
export const KEY_SCOPES = [
	'workshop-read',
	'workshop-write',
	'library-read',
	'library-write'
] as const;
export type KeyScope = (typeof KEY_SCOPES)[number];

/** The account documents a `library` key reaches; settings and game feedback stay out. */
export const LIBRARY_DOC_KINDS: readonly DocKind[] = DOC_KINDS.filter(
	(kind) => kind !== 'settings' && kind !== 'feedback'
);

/** Keys one account may have at once. */
export const MAX_KEYS = 10;
/** A key's name, which says what uses it. */
export const KEY_NAME_MAX = 40;

/** Starts every key, so it is easy to spot in a file or a log. */
export const KEY_PREFIX = 'key';

const KEY_ID = /^[\w-]{12}$/;
const KEY_SECRET = /^[\w-]{43}$/;

/** A key as Account settings lists it. The secret is never sent again. */
export interface AccountKey {
	id: string;
	name: string;
	scopes: KeyScope[];
	createdAt: number;
	/** To the hour; null until first used. */
	lastUsedAt: number | null;
}

/** `POST /api/account/keys` body. */
export interface CreateKeyRequest {
	name: string;
	scopes: KeyScope[];
}
/** `POST /api/account/keys` answer: the only time `key` is sent. */
export interface CreateKeyResponse {
	key: string;
	info: AccountKey;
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

/** A key's scopes as sent: at least one, each known, each once, in `KEY_SCOPES` order. */
export function readScopes(value: unknown): KeyScope[] | undefined {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	if (!value.every((scope) => (KEY_SCOPES as readonly unknown[]).includes(scope))) {
		return undefined;
	}
	return KEY_SCOPES.filter((scope) => value.includes(scope));
}

/** A key's name as sent, trimmed; undefined when empty or too long. */
export function readKeyName(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const name = value.trim().replace(/\s+/g, ' ');
	return name.length > 0 && name.length <= KEY_NAME_MAX ? name : undefined;
}

/** Stored scopes back to a list; unknown ones (none today) are dropped. */
export function storedScopes(text: string): KeyScope[] {
	return KEY_SCOPES.filter((scope) => text.split(',').includes(scope));
}
