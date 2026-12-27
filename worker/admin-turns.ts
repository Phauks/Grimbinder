/**
 * How often one admin may delete someone's account or a group (Trevor, 2026-12-27), so a stolen
 * admin account can't empty the site. Kept in the ReportBox (report-box.ts), which counts one at a
 * time, so acts sent together can't pass the limit together.
 */
import {
	DELETIONS_PER_DAY,
	DELETIONS_PER_HOUR
} from '../src/lib/core/protocol/admin/act-protocol.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const TABLES = `
	CREATE TABLE IF NOT EXISTS admin_deletion (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		admin TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	-- When each admin was last stopped, so the others hear of it once an hour and not each time.
	CREATE TABLE IF NOT EXISTS admin_stopped (admin TEXT PRIMARY KEY, at INTEGER NOT NULL);
`;

export function turnTables(sql: SqlStorage): void {
	sql.exec(TABLES);
}

/** `id` gives the turn back when nothing was deleted; `tell` is the first refusal in an hour. */
export type DeletionTurn = { ok: true; id: number } | { ok: false; tell: boolean };

export function takeDeletion(sql: SqlStorage, admin: string, now: number): DeletionTurn {
	sql.exec('DELETE FROM admin_deletion WHERE at <= ?', now - DAY_MS);
	const { day, hour } = sql
		.exec<{ day: number; hour: number }>(
			`SELECT COUNT(*) AS day, COALESCE(SUM(at > ?), 0) AS hour
			 FROM admin_deletion WHERE admin = ?`,
			now - HOUR_MS,
			admin
		)
		.one();
	if (day < DELETIONS_PER_DAY && hour < DELETIONS_PER_HOUR) {
		const { id } = sql
			.exec<{ id: number }>(
				'INSERT INTO admin_deletion (admin, at) VALUES (?, ?) RETURNING id',
				admin,
				now
			)
			.one();
		return { ok: true, id };
	}
	const { rowsWritten } = sql.exec(
		`INSERT INTO admin_stopped (admin, at) VALUES (?1, ?2)
		 ON CONFLICT (admin) DO UPDATE SET at = ?2 WHERE at <= ?3`,
		admin,
		now,
		now - HOUR_MS
	);
	return { ok: false, tell: rowsWritten > 0 };
}

export function returnDeletion(sql: SqlStorage, id: number): void {
	sql.exec('DELETE FROM admin_deletion WHERE id = ?', id);
}
