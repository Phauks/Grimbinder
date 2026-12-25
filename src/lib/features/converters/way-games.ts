/** The two games of a converter as this device knows them: built in, in the Library, or given. */
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { targetOfFile, type TargetGame } from '#lib/core/converters/convert-script.ts';
import type { Character } from '#lib/core/data/index.ts';
import { contentCharacter } from '#lib/core/modes/game-contents.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import { officialData } from '#lib/features/characters/game-data.svelte.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';

type Known = readonly GameFile[];
const fileOf = (id: string | undefined, given: Known) =>
	customGames.list.find((g) => g.id === id) ?? given.find((g) => g.id === id);

/** A game's characters by id; empty when this device doesn't have it. */
export function charactersOf(
	id: string | undefined,
	given: Known = []
): ReadonlyMap<string, Character> {
	if (id === undefined || id === MAIN_GAME.id)
		return (officialData.current?.byId as ReadonlyMap<string, Character> | undefined) ?? new Map();
	const game = fileOf(id, given);
	return new Map((game?.characters ?? []).map((c) => [c.id as string, contentCharacter(c)]));
}

/** The game to convert to; the built-in one's characters go in a script by id alone. */
export function targetGame(id: string | undefined, name: string): TargetGame | undefined {
	if (id !== undefined && id !== MAIN_GAME.id) {
		const game = fileOf(id, []);
		return game && targetOfFile(game);
	}
	const all = officialData.current;
	return (
		all && {
			name,
			meta: { id: '_meta' },
			entries: new Map(all.characters.map((c) => [c.id as string, c.id])),
			types: MAIN_GAME.types
		}
	);
}
