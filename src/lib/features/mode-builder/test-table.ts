import {
	collectionGame,
	collectionScriptKey,
	collectionScripts,
	SCRIPT_COLLECTIONS
} from '#lib/core/data/script-collections.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import type { Character, GameData, Script } from '#lib/core/data/index.ts';
import { rulesetById, rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { characterLookup, type CharacterLookup } from '#lib/core/model/characters.ts';

/**
 * What a test of the file in the Game designer is written with (M100): the game its script
 * plays, for its teams and types, and the characters a player of the test can be.
 */
export interface TestTable {
	ruleset: Ruleset;
	/** Every character the test may name, by id. */
	characters: CharacterLookup;
	/** The ones to choose from: the script's own, or all of the game's when it names none. */
	choices: readonly Character[];
}

export function testTable(script: Script, data: GameData): TestTable {
	const ruleset = rulesetOf(script);
	const characters = characterLookup(data, script);
	const types = new Set<string>(ruleset.types.map((type) => type.id));
	const own = script.entries.flatMap((e) => {
		const character = e.kind === 'custom' ? e.character : characters.get(e.id);
		return character ? [character] : [];
	});
	const choices = own.length ? own : [...characters.values()].filter((c) => types.has(c.type));
	return { ruleset, characters, choices };
}

interface BundledScript {
	key: string;
	name: string;
	game: string;
	types: ReadonlySet<string>;
}

const fieldOf = (entry: unknown, key: string): unknown =>
	typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>)[key] : undefined;

/**
 * The bundled scripts a test can play on, by the key a tests file names them with. A script in
 * two collections is listed once, as the first, which is the one a test plays.
 */
export const BUNDLED_SCRIPTS: readonly BundledScript[] = SCRIPT_COLLECTIONS.flatMap((collection) =>
	collectionScripts(collection).map((script) => {
		const meta = script.json.find((e) => fieldOf(e, 'id') === '_meta');
		const key = collectionScriptKey(script);
		return {
			key,
			name: String(fieldOf(meta, 'name') ?? key),
			game: collectionGame(collection),
			types: new Set(
				script.json.flatMap((e) => {
					const team = fieldOf(e, 'team');
					return typeof team === 'string' ? [team] : [];
				})
			)
		};
	})
).filter((script, at, all) => all.findIndex((s) => s.key === script.key) === at);

/** The name of the game a bundled script plays, its heading in the Script drop-down. */
export function scriptGameName(script: BundledScript): string {
	return rulesetById(script.game)?.name ?? script.game;
}

/**
 * The bundled script a new test plays on: the first of the game the file is for, or, for a
 * game of one's own, the first whose characters are all of its types. None for Clocktower
 * types, whose characters need no script.
 */
export function startingScript(game: string | undefined, ruleset: Ruleset): string | undefined {
	if (game === DEFAULT_GAME) return undefined;
	const types = new Set<string>(ruleset.types.map((type) => type.id));
	return BUNDLED_SCRIPTS.find((s) =>
		game ? s.game === game : s.types.size > 0 && [...s.types].every((type) => types.has(type))
	)?.key;
}
