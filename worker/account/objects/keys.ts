/** An account's API keys as its storage has them (the `api_keys` table, user-tables.ts). */
import { storedScopes, type AccountKey } from '../../../src/lib/features/account/account-keys.ts';

/** A row of `api_keys`, as listed. */
export type KeyRow = {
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

/** Every key, oldest first, without its secret. */
export function readKeys(sql: SqlStorage): AccountKey[] {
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
