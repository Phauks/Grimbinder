/**
 * The characters of an achievements set's game, by id, for its medallions and its words: TPI's
 * for Blood on the Clocktower, else the game's own as its bundled scripts write them.
 */
import { gameCharacters } from '#lib/core/data/game-characters.ts';
import type { Character } from '#lib/core/data/index.ts';
import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';

const cache = new Map<string, ReadonlyMap<string, Character>>();

/** The game's characters by id; empty until the app's own data has loaded (it starts loading). */
export function setCharacters(game: string): ReadonlyMap<string, Character> {
	const data = officialData.current;
	if (!data) {
		void loadOfficialData();
		return new Map();
	}
	let found = cache.get(game);
	if (!found) {
		found = new Map(gameCharacters(game, data).map((c) => [c.id, c]));
		cache.set(game, found);
	}
	return found;
}
