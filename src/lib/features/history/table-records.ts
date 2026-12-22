/**
 * The records of the games played without a board (`table-games.ts`), kept on this device.
 * A board game's record is worked out from its saved game whenever History opens; these games
 * keep only the round in play, so each one's record is written as it ends. Records in another
 * format read as none (never migrated, Trevor 2026-11-10).
 */
import { GAME_RECORD_VERSION, type GameRecord } from '#lib/core/stats/record.ts';
import { tableRecord, type TableResult } from '#lib/core/stats/table-record.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-records:v1';
/** The most kept; the oldest go first. */
export const TABLE_RECORDS_KEPT = 500;

function isRecord(raw: unknown): raw is GameRecord {
	if (typeof raw !== 'object' || raw === null) return false;
	const r = raw as Partial<GameRecord>;
	return (
		r.recordVersion === GAME_RECORD_VERSION &&
		typeof r.gameId === 'string' &&
		typeof r.game === 'string' &&
		typeof r.endedAt === 'number' &&
		Array.isArray(r.seats) &&
		typeof r.characters === 'object' &&
		r.characters !== null
	);
}

/** Every kept record, oldest first. */
export function tableRecords(): GameRecord[] {
	const raw = readStored(KEY);
	return Array.isArray(raw) ? raw.filter(isRecord) : [];
}

/** Keeps a finished game's record. */
export function keepTableRecord(result: TableResult, now: number = Date.now()): void {
	const record = tableRecord(result, { gameId: crypto.randomUUID(), createdAt: now, endedAt: now });
	writeStored(KEY, [...tableRecords(), record].slice(-TABLE_RECORDS_KEPT));
}

/** Forgets records, by game id. */
export function forgetTableRecords(gameIds: readonly string[]): void {
	const gone = new Set(gameIds);
	writeStored(
		KEY,
		tableRecords().filter((r) => !gone.has(r.gameId))
	);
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
