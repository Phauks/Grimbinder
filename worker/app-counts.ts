/**
 * The anonymous counts (src/lib/core/protocol/errors/counts-protocol.ts), a table in the one
 * GameLedger: a number for each day, version and kind, so nothing in it is about one person or
 * one moment. Days older than COUNT_DAYS are deleted as new ones come; each day's totals stay
 * (day-totals.ts).
 */
import {
	COUNT_DAYS,
	type AppCount,
	type AppCounts,
	type CountPeriod
} from '../src/lib/core/protocol/errors/counts-protocol.ts';
import { addToDay, dayOf, readDayCounts } from './day-totals.ts';

/**
 * Different lines one day may hold. Far more than the app can cause; a flood of made-up errors
 * stops adding lines there, while the ones already counted go on.
 */
export const MAX_DAY_LINES = 1000;

const DAY = 24 * 60 * 60 * 1000;

export function createCounts(sql: SqlStorage): void {
	sql.exec(`
		CREATE TABLE IF NOT EXISTS app_count (
			day TEXT NOT NULL,
			build TEXT NOT NULL,
			kind TEXT NOT NULL,
			area TEXT NOT NULL,
			name TEXT NOT NULL,
			place TEXT NOT NULL,
			handled INTEGER NOT NULL,
			count INTEGER NOT NULL,
			PRIMARY KEY (day, build, kind, area, name, place, handled)
		) WITHOUT ROWID;
	`);
}

export function addCount(sql: SqlStorage, { kind, build, error }: AppCount, now: number): void {
	const day = dayOf(now);
	addToDay(sql, day, kind);
	const line = [
		day,
		build,
		kind,
		error?.area ?? '',
		error?.name ?? '',
		error?.place ?? '',
		error?.handled ? 1 : 0
	];
	const known = sql.exec(
		`UPDATE app_count SET count = count + 1 WHERE day = ? AND build = ? AND kind = ?
			AND area = ? AND name = ? AND place = ? AND handled = ?`,
		...line
	).rowsWritten;
	if (known) return;
	const lines = sql
		.exec<{ n: number }>('SELECT count(*) AS n FROM app_count WHERE day = ?', day)
		.one().n;
	// The first of a day clears the days that are too old.
	if (lines === 0) dropOldCounts(sql, now);
	if (lines < MAX_DAY_LINES)
		sql.exec('INSERT INTO app_count VALUES (?, ?, ?, ?, ?, ?, ?, 1)', ...line);
}

export function dropOldCounts(sql: SqlStorage, now: number): void {
	sql.exec('DELETE FROM app_count WHERE day <= ?', dayOf(now - COUNT_DAYS * DAY));
}

export function readCounts(sql: SqlStorage, days: CountPeriod, now: number): AppCounts {
	const kept = days === 'all' ? COUNT_DAYS : Math.min(days, COUNT_DAYS);
	const after = dayOf(now - kept * DAY);
	const versions = sql
		.exec<{ build: string; since: string; started: number; joined: number; errors: number }>(
			`SELECT build, min(day) AS since,
				sum(CASE kind WHEN 'game-started' THEN count ELSE 0 END) AS started,
				sum(CASE kind WHEN 'game-joined' THEN count ELSE 0 END) AS joined,
				sum(CASE kind WHEN 'error' THEN count ELSE 0 END) AS errors
			FROM app_count WHERE day > ? GROUP BY build ORDER BY since DESC, build`,
			after
		)
		.toArray();
	// SQLite takes `build` from the row that holds max(day): the newest version it happened in.
	const errors = sql
		.exec<{
			area: string;
			name: string;
			place: string;
			handled: number;
			count: number;
			build: string;
			last: string;
		}>(
			`SELECT area, name, place, handled, sum(count) AS count, build, max(day) AS last
			FROM app_count WHERE day > ? AND kind = 'error'
			GROUP BY area, name, place, handled ORDER BY count DESC, last DESC LIMIT 500`,
			after
		)
		.toArray();
	const first = days === 'all' ? '' : dayOf(now - (days - 1) * DAY);
	return {
		days: readDayCounts(sql, first),
		versions,
		errors: errors.map((e) => ({ ...e, handled: e.handled === 1 }))
	};
}
