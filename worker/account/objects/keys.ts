/** An account's API keys as its storage has them (the `api_keys` table, user-tables.ts). */
import {
	keyText,
	MAX_KEYS,
	storedScopes,
	type AccountKey,
	type KeyRequest,
	type KeyScope
} from '../../../src/lib/core/protocol/account/account-keys.ts';
import { addressAllowed } from '../../../src/lib/core/protocol/account/key-addresses.ts';
import { randomToken, sameHash, sha256 } from '../crypto.ts';
import { HOUR_MS } from './shared.ts';
import { noteUse } from './use.ts';

/** `last_used_at` is written at most this often, so uses don't each cost a write. */
const USED_GRANULARITY_MS = HOUR_MS;

/** What a key may reach: its scopes, and its Workshop items (null for all). */
export type KeyReach = { scopes: KeyScope[]; items: string[] | null };

/** A row of `api_keys`, as listed. */
type KeyRow = {
	id: string;
	name: string;
	scopes: string;
	items: string | null;
	addresses: string | null;
	created_at: number;
	starts_at: number | null;
	expires_at: number | null;
	last_used_at: number | null;
};

/** Every key that has not ended, oldest first, without its secret. */
export function listKeys(sql: SqlStorage, now: number): AccountKey[] {
	dropExpiredKeys(sql, now);
	return sql
		.exec<KeyRow>(
			`SELECT id, name, scopes, items, addresses, created_at, starts_at, expires_at,
			   last_used_at
			 FROM api_keys ORDER BY created_at`
		)
		.toArray()
		.map((row) => ({
			id: row.id,
			name: row.name,
			scopes: storedScopes(row.scopes),
			items: row.items === null ? null : (JSON.parse(row.items) as string[]),
			addresses: row.addresses === null ? null : (JSON.parse(row.addresses) as string[]),
			createdAt: row.created_at,
			startsAt: row.starts_at,
			expiresAt: row.expires_at,
			lastUsedAt: row.last_used_at
		}));
}

/**
 * Ends the account's admin keys: when its other devices are signed out, by its owner, an admin or
 * a new password, and when it sets up a new second step. Each may be because someone else got in.
 */
export function endAdminKeys(sql: SqlStorage): void {
	sql.exec("DELETE FROM api_keys WHERE scopes LIKE 'admin.%'");
}

/** An ended key is gone, like a revoked one. */
function dropExpiredKeys(sql: SqlStorage, now: number): void {
	sql.exec('DELETE FROM api_keys WHERE expires_at IS NOT NULL AND expires_at <= ?', now);
}

/** Makes a key; its text is returned only now. Undefined when the account has MAX_KEYS. */
export async function createKey(
	sql: SqlStorage,
	accountId: string,
	asked: KeyRequest,
	now: number
): Promise<{ key: string; info: AccountKey } | undefined> {
	dropExpiredKeys(sql, now);
	const count = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM api_keys').one().n;
	if (count >= MAX_KEYS) return undefined;
	const keyId = randomToken(9);
	const secret = randomToken();
	sql.exec(
		`INSERT INTO api_keys (id, name, scopes, items, addresses, secret_hash, created_at,
		   starts_at, expires_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		keyId,
		asked.name,
		asked.scopes.join(','),
		asked.items && JSON.stringify(asked.items),
		asked.addresses && JSON.stringify(asked.addresses),
		await sha256(`key:${secret}`),
		now,
		asked.startsAt,
		asked.expiresAt
	);
	return {
		key: keyText({ accountId, keyId, secret }),
		info: { ...asked, id: keyId, createdAt: now, lastUsedAt: null }
	};
}

/** Changes everything about a key but its text. Undefined when there is no such key. */
export function updateKey(
	sql: SqlStorage,
	id: string,
	asked: KeyRequest,
	now: number
): AccountKey | undefined {
	dropExpiredKeys(sql, now);
	const changed = sql.exec(
		`UPDATE api_keys SET name = ?, scopes = ?, items = ?, addresses = ?, starts_at = ?,
		   expires_at = ?
		 WHERE id = ?`,
		asked.name,
		asked.scopes.join(','),
		asked.items && JSON.stringify(asked.items),
		asked.addresses && JSON.stringify(asked.addresses),
		asked.startsAt,
		asked.expiresAt,
		id
	).rowsWritten;
	if (!changed) return undefined;
	return listKeys(sql, now).find((key) => key.id === id);
}

/**
 * What the key may reach, or undefined when it isn't valid: unknown, ended, not started yet,
 * or used from an address it doesn't allow (`address` is where the request came from).
 */
export async function checkKey(
	sql: SqlStorage,
	keyId: string,
	secret: string,
	now: number,
	address: string | null
): Promise<KeyReach | undefined> {
	dropExpiredKeys(sql, now);
	const row = sql
		.exec<KeyRow & { secret_hash: string }>(
			`SELECT scopes, items, addresses, starts_at, secret_hash, last_used_at
			 FROM api_keys WHERE id = ?`,
			keyId
		)
		.toArray()[0];
	if (!row || !sameHash(row.secret_hash, await sha256(`key:${secret}`))) return undefined;
	if (row.starts_at !== null && now < row.starts_at) return undefined;
	const addresses = row.addresses === null ? null : (JSON.parse(row.addresses) as string[]);
	if (addresses && !addressAllowed(address, addresses)) return undefined;
	if (row.last_used_at === null || now - row.last_used_at > USED_GRANULARITY_MS) {
		sql.exec('UPDATE api_keys SET last_used_at = ? WHERE id = ?', now, keyId);
		noteUse(sql, now);
	}
	return {
		scopes: storedScopes(row.scopes),
		items: row.items === null ? null : (JSON.parse(row.items) as string[])
	};
}
