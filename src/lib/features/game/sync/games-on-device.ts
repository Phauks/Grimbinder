/**
 * This device's saved games, each with everything kept beside it (game-docs.ts), for what takes a
 * whole game to another device: account sync, and moving between a browser and our app.
 */
import { endedGames, parseEndedGame } from '#lib/features/board/game-progress.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { deviceGameStore } from '#lib/features/game/game-store.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { recapShares } from '#lib/features/history/recap-share.ts';
import { gameFeedback } from '#lib/features/room/game-feedback.svelte.ts';
import { gameResults } from '#lib/features/room/game-result.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { besideKey, KEPT_BESIDE } from './game-docs.ts';
import type { GamesOnDevice } from './sync-games.ts';

export const gamesOnDevice: GamesOnDevice = {
	ids: async () => (await deviceGameStore().ids()).filter((id) => !isSideGame(id)),
	async read(gameId) {
		const saved = await deviceGameStore()
			.load(gameId)
			// Saved by another build: it can't be opened here, so it isn't sent either.
			.catch(() => undefined);
		if (!saved) return undefined;
		const beside = KEPT_BESIDE.flatMap((part) => {
			const text = readStoredText(besideKey(part, gameId));
			return text === undefined ? [] : [[part, text] as const];
		});
		const ended = endedGames.read()[gameId];
		const result = gameResults.read(gameId);
		const recap = recapShares.read(gameId);
		return {
			saved,
			beside: Object.fromEntries(beside),
			...(ended ? { ended } : {}),
			...(result ? { result } : {}),
			...(recap ? { recap } : {})
		};
	},
	async write({ saved, beside, ended, result, recap }) {
		const { gameId } = saved;
		await deviceGameStore().save(saved);
		for (const part of KEPT_BESIDE) writeStoredText(besideKey(part, gameId), beside[part]);
		endedGames.set(gameId, parseEndedGame(ended));
		gameResults.set(gameId, result);
		recapShares.set(gameId, recap);
		gameSettings.reread(gameId);
	},
	async delete(gameId) {
		await deviceGameStore().delete(gameId);
		for (const part of KEPT_BESIDE) writeStoredText(besideKey(part, gameId), undefined);
		endedGames.set(gameId, undefined);
		gameFeedback.forget(gameId);
		gameSettings.reread(gameId);
	}
};
