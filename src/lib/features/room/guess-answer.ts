import { characterLookup, type CharacterLookup, type Game } from '#lib/core/model/index.ts';
import { openSession, readSavedGame } from '#lib/core/engine/index.ts';
import type { SharedGrimoire } from '#lib/core/sync/room.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

/** A finished game to score spectators' guesses by: who was who, and the characters it names. */
export interface FinishedGame {
	game: Game;
	characters: CharacterLookup;
}

/**
 * The game in the finished grimoire the Storyteller shared, or nothing when this build can't
 * read it: the grimoire itself says why (SharedBoard), and the guesses show unscored.
 */
export async function finishedGame(shared: SharedGrimoire): Promise<FinishedGame | undefined> {
	try {
		const { game } = openSession(readSavedGame(shared.saved).log);
		return { game, characters: characterLookup(await loadOfficialData(), game.script) };
	} catch (e) {
		reportError(e, { area: 'play', notify: false });
		return undefined;
	}
}
