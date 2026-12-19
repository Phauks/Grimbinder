import { deriveGameRecord, type GameRecord } from '#lib/core/stats/index.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { gameStore } from '#lib/features/game/session.svelte.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { endedGames } from '#lib/features/board/device-notes.ts';
import { tableRecords } from './table-records.ts';

/**
 * The records of the games ended on this device. A board game's is worked out from its saved
 * log each time (Trevor, 2026-10-16), so reopened and edited games are always current; a game
 * that can no longer be read is left out. A game played without a board kept its own record
 * as it ended (`table-records.ts`).
 */
export async function loadGameRecords(): Promise<GameRecord[]> {
	const [data, { games }] = await Promise.all([loadOfficialData(), gameStore().list()]);
	const ended = endedGames.read();
	// The games the app made for its own pages never count (plans M37, M95).
	const records = await Promise.all(
		games
			.filter((g) => ended[g.gameId] && !isSideGame(g.gameId))
			.map(async (g) => {
				const saved = await gameStore()
					.load(g.gameId)
					.catch(() => undefined);
				return saved ? deriveGameRecord(saved, ended[g.gameId], data) : undefined;
			})
	);
	return [...records.filter((r) => r !== undefined), ...tableRecords()];
}
