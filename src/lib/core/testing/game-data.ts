/**
 * Test support only (never import from app code): Last Orders' characters as the app's game
 * data, for tests of the engine. It reads the game's own file, so a test plays the characters
 * people download. Tests of the official data itself read `committed-data.ts`.
 */
import { indexJinxes } from '#lib/core/data/jinxes.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { loadScript } from '#lib/core/data/script.ts';
import type { Character, CharacterId, Jinx } from '#lib/core/data/types.ts';
import { gameNightSheet } from '#lib/core/rules/night/game-sheet.ts';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { committedGameData } from './committed-data.ts';

/** The game's scripts that stand where the app's editions do. */
const EDITIONS: Readonly<Record<string, string>> = {
	'first-round': 'tb',
	'bad-blood': 'bmr',
	'loose-talk': 'snv'
};

function load(): GameData {
	const { id, name, version, game, characters: written, scripts } = lastOrders;
	const meta = { id: '_meta', name, game: { ...game, id, name, version } };
	const script = loadScript([meta, ...written], committedGameData()).script!;
	const editions = new Map(
		scripts.flatMap((s) =>
			s.id in EDITIONS ? s.characters.map((c) => [c, EDITIONS[s.id]] as const) : []
		)
	);
	const characters = script.characters.map((c): Character => {
		const own = { ...c };
		// What a script's own character carries and the app's committed characters don't.
		for (const key of ['game', 'image', 'firstNight', 'otherNight'] as const) delete own[key];
		const ruleCharacter = c.type === 'fabled' || c.type === 'loric';
		return { ...own, edition: ruleCharacter ? c.type : (editions.get(c.id) ?? 'carousel') };
	});
	const jinxes = script.homebrewJinxes.map(({ characters: pair, reason }): Jinx => ({
		characters: pair,
		reason
	}));
	return {
		characters,
		byId: new Map(characters.map((c) => [c.id, c])),
		jinxes: indexJinxes(jinxes),
		nightSheet: gameNightSheet(script.characters)!
	};
}

let cached: GameData | undefined;

/** Last Orders as the app's game data. */
export const testGameData = (): GameData => (cached ??= load());

/** Every one of its characters by id, each carrying its rules block. */
export const testGameCharacters = (): ReadonlyMap<CharacterId, Character> => testGameData().byId;

/** One of its characters by id; throws when it has none. */
export function testGameCharacter(id: CharacterId): Character {
	const character = testGameData().byId.get(id);
	if (!character) throw new Error(`Last Orders has no character "${id}"`);
	return character;
}
