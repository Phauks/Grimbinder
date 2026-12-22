/**
 * Where the records of games played without a board are kept (`table-records.ts`), on its own so
 * account sync, which every page loads, doesn't bring in the statistics.
 */
import { GAME_RECORD_VERSION, type GameRecord } from '#lib/core/stats/record.ts';
import { StoredList } from '#lib/ui/stored-list.ts';

const KEY = 'grim-games:table-records:v1';
export function isTableRecord(raw: unknown): raw is GameRecord {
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

export const tableRecordList = new StoredList(KEY, isTableRecord);
