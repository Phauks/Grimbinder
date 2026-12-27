/**
 * Test support only (never import from app code): Last Orders' characters as the app's game
 * data, for tests of the engine. It reads the game's own file, so a test plays the characters
 * people download.
 */
import type { GameData } from '#lib/core/data/game-data.ts';
import { gameDataOf } from '#lib/core/modes/game-file-data.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { LoadedScript } from '#lib/core/data/script.ts';
import type { Character, CharacterId } from '#lib/core/data/types.ts';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import type { GameFile } from '#lib/core/modes/types.ts';

let cached: GameData | undefined;

/** Last Orders as the app's game data. */
export const testGameData = (): GameData =>
	(cached ??= gameDataOf(lastOrders as unknown as GameFile));

/** Every one of its characters by id, each carrying its rules block. */
export const testGameCharacters = (): ReadonlyMap<CharacterId, Character> => testGameData().byId;

let rules: ReadonlyMap<CharacterId, CharacterRules> | undefined;

/** The rules blocks of its characters, by id. */
export const testGameRules = (): ReadonlyMap<CharacterId, CharacterRules> =>
	(rules ??= new Map(
		testGameData().characters.flatMap((c) => (c.rules ? [[c.id, c.rules] as const] : []))
	));

/** One of its characters by id; throws when it has none. */
export function testGameCharacter(id: CharacterId): Character {
	const character = testGameData().byId.get(id);
	if (!character) throw new Error(`Last Orders has no character "${id}"`);
	return character;
}

/** One of the game's own scripts. */
export type TestGameScript = 'first-round' | 'bad-blood' | 'loose-talk';

/** Every character one of its scripts lists, Strangers included, in the game's order. */
export function testGameCast(id: TestGameScript): Character[] {
	const listed = new Set(lastOrders.scripts.find((s) => s.id === id)!.characters);
	return testGameData().characters.filter((c) => listed.has(c.id));
}

/** One of its scripts, loaded with the characters that can be in a bag. */
export function testGameScript(id: TestGameScript): LoadedScript {
	const { name } = lastOrders.scripts.find((s) => s.id === id)!;
	return {
		name,
		meta: { name },
		characters: testGameCast(id).filter((c) => typeRole(MAIN_GAME, c.type) === 'dealt'),
		homebrew: [],
		homebrewJinxes: [],
		renamedIds: {}
	};
}
