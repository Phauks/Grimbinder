import {
	collectionGame,
	collectionScriptKey,
	collectionScripts,
	SCRIPT_COLLECTIONS
} from '#lib/core/data/script-collections.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import type { Character, GameData, Script } from '#lib/core/data/index.ts';
import { rulesetById, rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { libraryGames } from '#lib/core/data/ruleset/moved-games.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { BOARD_FORMS, type FormKit } from '#lib/core/item-tests/entry-forms.ts';
import { characterLookup, type CharacterLookup } from '#lib/core/model/characters.ts';
import type { RoundKind } from './rounds/round-games.ts';
import type { TeamsAndRoles } from './table/table-fields.ts';

/** A game the app runs has roles, not characters. */
export const NO_CHARACTERS: CharacterLookup = new Map();

type Named = { readonly id: string; readonly name: string };
type Typed = { readonly id: string; readonly one: string; readonly many: string };
export interface TestGame extends Named {
	readonly alignments: readonly Named[];
	readonly types: readonly (Typed & { readonly nightKill?: unknown })[];
}

/**
 * What a test of the file in the Game designer is written with (M100): the game its script
 * plays, for its teams and types, and the characters a player of the test can be.
 */
export interface TestTable {
	/** The steps and checks its kind of game has. */
	forms: FormKit;
	/** The game's name, teams and types; the types of a game the app runs are its roles. */
	ruleset: TestGame;
	/** A game of elections' parts, a one night game's, or a secret word game's. */
	election?: ElectionParts;
	night?: NightParts;
	word?: WordParts;
	/** Which of the games played a round at a time it is, for the words of its steps and checks. */
	round?: RoundKind;
	/** A game the app runs, whose players have roles rather than characters. */
	roles?: TeamsAndRoles;
	/** The cards of one, by the id its tests name them with. */
	cards?: readonly { value: string; label: string }[];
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
	return { forms: BOARD_FORMS, ruleset, characters, choices };
}

interface TestableScript {
	key: string;
	name: string;
	game: string;
	types: ReadonlySet<string>;
}

const fieldOf = (entry: unknown, key: string): unknown =>
	typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>)[key] : undefined;

function testable(key: string, game: string, json: readonly unknown[]): TestableScript {
	const meta = json.find((e) => fieldOf(e, 'id') === '_meta');
	return {
		key,
		name: String(fieldOf(meta, 'name') ?? key),
		game,
		types: new Set(
			json.flatMap((e) => {
				const team = fieldOf(e, 'team');
				return typeof team === 'string' ? [team] : [];
			})
		)
	};
}

/**
 * The bundled scripts a test can play on, by the key a tests file names them with. A script in
 * two collections is listed once, as the first, which is the one a test plays.
 */
const BUNDLED_SCRIPTS: readonly TestableScript[] = SCRIPT_COLLECTIONS.flatMap((collection) =>
	collectionScripts(collection).map((script) =>
		testable(collectionScriptKey(script), collectionGame(collection), script.json)
	)
);

/** Those and the scripts of the Library's games (`testsContext` finds both). */
export function testScripts(): TestableScript[] {
	const library = libraryGames().flatMap(({ ruleset, scripts }) =>
		scripts.map(({ id, json }) => testable(id, ruleset.id, json))
	);
	return [...BUNDLED_SCRIPTS, ...library].filter(
		(script, at, all) => all.findIndex((s) => s.key === script.key) === at
	);
}

/** The name of the game a script plays, its heading in the Script drop-down. */
export function scriptGameName(script: TestableScript): string {
	return rulesetById(script.game)?.name ?? script.game;
}

/**
 * The script a new test plays on: the first of the game the file is for, or, for a
 * game of one's own, the first whose characters are all of its types. None for Clocktower
 * types, whose characters need no script.
 */
export function startingScript(game: string | undefined, ruleset: TestGame): string | undefined {
	if (game === DEFAULT_GAME) return undefined;
	const types = new Set<string>(ruleset.types.map((type) => type.id));
	return testScripts().find((s) =>
		game ? s.game === game : s.types.size > 0 && [...s.types].every((type) => types.has(type))
	)?.key;
}
