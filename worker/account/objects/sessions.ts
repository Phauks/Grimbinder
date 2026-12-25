/** An account's sign-in sessions as its storage has them (`sessions`, `session_place`, user-tables.ts). */
import type {
	DevicePlace,
	DeviceSession
} from '../../../src/lib/core/protocol/account/account-protocol.ts';

/** Where a session was last used from. */
export function setPlace(sql: SqlStorage, id: string, { city, country }: DevicePlace): void {
	sql.exec(
		'INSERT OR REPLACE INTO session_place (id, city, country) VALUES (?, ?, ?)',
		id,
		city ?? null,
		country ?? null
	);
}

/** Every session, last used first; `currentId` is the one asking. */
export function readSessions(sql: SqlStorage, currentId: string): DeviceSession[] {
	return sql
		.exec<{
			id: string;
			device: string;
			created_at: number;
			last_seen_at: number;
			city: string | null;
			country: string | null;
		}>(
			`SELECT s.id, s.device, s.created_at, s.last_seen_at, p.city, p.country
			FROM sessions s LEFT JOIN session_place p ON p.id = s.id ORDER BY s.last_seen_at DESC`
		)
		.toArray()
		.map((row) => ({
			id: row.id,
			device: row.device,
			createdAt: row.created_at,
			lastSeenAt: row.last_seen_at,
			current: row.id === currentId,
			...(row.city ? { city: row.city } : {}),
			...(row.country ? { country: row.country } : {})
		}));
}
