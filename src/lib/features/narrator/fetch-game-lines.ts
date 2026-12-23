/** Fetches a game's narrator lines as soon as its characters are dealt, for every night of it. */
import type { GameData } from '#lib/core/data/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { boardNightSteps, tonight } from '#lib/core/rules/night/board-steps.ts';
import { narrateNight } from '#lib/core/rules/night/narration.ts';
import { fetchNightLines } from './night-lines.ts';

export async function fetchGameLines(
	game: Game,
	characters: CharacterLookup,
	data: GameData
): Promise<void> {
	for (const night of [tonight(game), 'other'] as const)
		await fetchNightLines(narrateNight(boardNightSteps(game, characters, night, data)));
}
