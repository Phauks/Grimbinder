/**
 * Numbers for the whole service by day, kept for good (Trevor, 2026-12-23: "Build it, keep for
 * good"), for the charts on the admins' Server page: how many games were started, phones joined
 * and errors met (app-counts.ts), and the call data sent (call-days.ts). A table in the one
 * GameLedger. One number for everybody each day, so nothing in it is about anyone.
 */
import type { CountKind, DayCounts } from '../src/lib/core/protocol/errors/counts-protocol.ts';
import type { CallDay } from '../src/lib/core/protocol/admin/call-days-protocol.ts';

const CALL_GB = 'call-gb';
/** Sign-in codes not sent because one address asked for too many, whoever asked. */
export const CODES_REFUSED = 'codes-refused';

/** The UTC day, as Cloudflare counts them. */
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

export function createDayTotals(sql: SqlStorage): void {
	sql.exec(`
		CREATE TABLE IF NOT EXISTS day_total (
			day TEXT NOT NULL,
			kind TEXT NOT NULL,
			amount REAL NOT NULL,
			PRIMARY KEY (day, kind)
		) WITHOUT ROWID;
	`);
}

export function addToDay(
	sql: SqlStorage,
	day: string,
	kind: CountKind | typeof CODES_REFUSED,
	amount = 1
): void {
	sql.exec(
		`INSERT INTO day_total VALUES (?, ?, ?)
			ON CONFLICT (day, kind) DO UPDATE SET amount = amount + excluded.amount`,
		day,
		kind,
		amount
	);
}

/** From `first` on, oldest first. */
export function readDayCounts(sql: SqlStorage, first: string): DayCounts[] {
	return sql
		.exec<{ day: string; started: number; joined: number; errors: number; refused: number }>(
			`SELECT day,
				sum(CASE kind WHEN 'game-started' THEN amount ELSE 0 END) AS started,
				sum(CASE kind WHEN 'game-joined' THEN amount ELSE 0 END) AS joined,
				sum(CASE kind WHEN 'error' THEN amount ELSE 0 END) AS errors,
				sum(CASE kind WHEN '${CODES_REFUSED}' THEN amount ELSE 0 END) AS refused
			FROM day_total WHERE day >= ? AND kind <> ? GROUP BY day ORDER BY day`,
			first,
			CALL_GB
		)
		.toArray();
}

/** A day read again only grows: Cloudflare counts late, and forgets days as they get old. */
export function saveCallDays(sql: SqlStorage, days: readonly CallDay[]): void {
	for (const { day, gb } of days) {
		sql.exec(
			`INSERT INTO day_total VALUES (?, ?, ?)
				ON CONFLICT (day, kind) DO UPDATE SET amount = max(amount, excluded.amount)`,
			day,
			CALL_GB,
			gb
		);
	}
}

/** Every day saved, oldest first. */
export function readCallDays(sql: SqlStorage): CallDay[] {
	return sql
		.exec<{ day: string; gb: number }>(
			'SELECT day, amount AS gb FROM day_total WHERE kind = ? ORDER BY day',
			CALL_GB
		)
		.toArray();
}
