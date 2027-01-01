import type { GameRecord } from '#lib/core/stats/record.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { endedGames } from '#lib/features/board/game-progress.ts';
import { tableRecords } from './table-records.ts';

/**
 * The records of the games ended on this device. A board game's is worked out from its saved
 * log each time (Trevor, 2026-10-16), so reopened and edited games are always current; a game
 * that can no longer be read is left out. A game played without a board kept its own record
 * as it ended (`table-records.ts`).
 *
 * Home counts them, so working a record out (the engine and every character) downloads only
 * once a board game has ended here.
 */
export async function loadGameRecords(): Promise<GameRecord[]> {
	const { games } = await gameStore().list();
	const ended = endedGames.read();
	// The games the app made for its own pages never count (plans M37, M95).
	const counted = games.filter((g) => ended[g.gameId] && !isSideGame(g.gameId));
	if (counted.length === 0) return tableRecords();
	const [{ deriveGameRecord }, data] = await Promise.all([
		import('#lib/core/stats/derive.ts'),
		import('#lib/features/characters/game-data.svelte.ts').then((m) => m.loadOfficialData())
	]);
	const records = await Promise.all(
		counted.map(async (g) => {
			const saved = await gameStore()
				.load(g.gameId)
				.catch(() => undefined);
			return saved ? deriveGameRecord(saved, ended[g.gameId], data) : undefined;
		})
	);
	return [...records.filter((r) => r !== undefined), ...tableRecords()];
}
