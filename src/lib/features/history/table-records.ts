/**
 * The records of the games played without a board (`core/stats/table-results.ts`), kept on this device
 * and in the signed-in account (`records-sync.svelte.ts`).
 * A board game's record is worked out from its saved game whenever History opens; these games
 * keep only the round in play, so each one's record is written as it ends. Records in another
 * format read as none (never migrated, Trevor 2026-11-10).
 */
import type { GameRecord } from '#lib/core/stats/record.ts';
import { tableRecord, type TableResult } from '#lib/core/stats/table-record.ts';
import { unlocks } from '#lib/features/achievements/unlocks.svelte.ts';
import { noteMoment } from '#lib/features/surveys/moments.ts';
import { tableRecordList } from './table-record-list.ts';

/** The most kept; the oldest go first. */
export const TABLE_RECORDS_KEPT = 500;

/** Every kept record, oldest first. */
export function tableRecords(): GameRecord[] {
	return tableRecordList.read().sort((a, b) => a.endedAt - b.endedAt);
}

/** Keeps a finished game's record. */
export function keepTableRecord(result: TableResult, now: number = Date.now()): void {
	const record = tableRecord(result, { gameId: crypto.randomUUID(), createdAt: now, endedAt: now });
	tableRecordList.write([...tableRecords(), record].slice(-TABLE_RECORDS_KEPT));
	unlocks.gameEnded(record.gameId);
	noteMoment('finished');
}

/** Forgets records, by game id. */
export function forgetTableRecords(gameIds: readonly string[]): void {
	const gone = new Set(gameIds);
	tableRecordList.write(tableRecords().filter((r) => !gone.has(r.gameId)));
}

/**
 * Keeps the record of a game that has just ended: one that ends with `next` and had not ended
 * before it. Each game's store calls this as its game moves on.
 */
export function keepOnEnd<G>(
	before: G | undefined,
	next: G | undefined,
	result: (game: G) => TableResult | undefined
): void {
	if (!next || (before && result(before))) return;
	const ended = result(next);
	if (ended) keepTableRecord(ended);
}
