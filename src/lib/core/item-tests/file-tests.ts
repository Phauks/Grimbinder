/**
 * Runs the tests of one game, game mode or special rule file on the game it makes (M100): the
 * file's own game, or its parts laid over the game it is for. The Game designer runs the file
 * being written, and Publish the one about to go to the Workshop, so both give one answer.
 */
import type { CharacterId, GameData, Script } from '#lib/core/data/index.ts';
import { rulesetById, rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	gameFileRuleset,
	gameScriptJson,
	type GameFile,
	type GameScript,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { playingGame, scriptContext, testsContext } from './context.ts';
import type { ItemTestsFile, TestScript } from './format.ts';
import { runTestsFile, type ItemTestContext, type TestResult } from './run.ts';

/** The file being tested, as far as it reads. */
export interface TestedFile {
	name: string;
	/** The game it is for, by id; none for a game of one's own. */
	game?: string;
	/** What the file makes; none while it has problems, so its tests play its game unchanged. */
	built?: GameMode | SpecialRule | GameFile;
}

/** A checked file as its tests see it. */
export function testedFile(built: GameMode | SpecialRule | GameFile): TestedFile {
	const game = built.kind === 'game' ? undefined : built.games[0]?.id;
	return { name: built.name, ...(game ? { game } : {}), built };
}

/**
 * What a test plays on: the script it names, with the file's game laid over it. In a game with
 * characters of its own, a test may name one of the game's scripts or list characters of the
 * game by id, and one that names none plays a script with every character the game holds.
 */
export function fileContext(
	file: TestedFile,
	script: TestScript | undefined,
	data: GameData
): ItemTestContext {
	const own = ownScript(file.built, script);
	if (own) return scriptContext(own, data);
	// A test that names no script plays an empty one of the file's game.
	const empty: Script = {
		meta: {
			name: file.name,
			...(file.game && rulesetById(file.game) ? { ruleset: file.game } : {})
		},
		entries: []
	};
	const loaded = testsContext(script, data, empty);
	const game = gamePlayed(file.built, loaded.script);
	return game ? playingGame(loaded, game) : loaded;
}

/** The game's own script a test plays, in TPI's format; none when it plays another. */
function ownScript(
	built: TestedFile['built'],
	script: TestScript | undefined
): unknown[] | undefined {
	if (built?.kind !== 'game' || !built.characters?.length) return undefined;
	const ids = built.characters.map((c) => c.id as CharacterId);
	const played =
		script === undefined
			? { id: 'all', name: built.name, characters: ids }
			: Array.isArray(script)
				? listed(built, script, ids)
				: built.scripts?.find((s) => s.id === script);
	return played && gameScriptJson(built, played);
}

/** A script of the game's own characters a test lists by id; none when it lists any other. */
function listed(
	{ name }: GameFile,
	script: readonly unknown[],
	own: readonly CharacterId[]
): GameScript | undefined {
	const characters = script.filter((id): id is CharacterId => own.includes(id as CharacterId));
	return characters.length === script.length ? { id: 'listed', name, characters } : undefined;
}

/** Every test of `tests`, on the file's game. */
export function runFileTests(file: TestedFile, tests: ItemTestsFile, data: GameData): TestResult[] {
	// One context for each script the tests name.
	const contexts: Record<string, ItemTestContext> = {};
	return runTestsFile(
		tests,
		(script) => (contexts[JSON.stringify(script ?? null)] ??= fileContext(file, script, data))
	);
}

/** The file's own game, or its parts over the script's; none when it leaves the game as it is. */
function gamePlayed(built: TestedFile['built'], script: Script): Ruleset | undefined {
	if (!built) return undefined;
	if (built.kind === 'game') return gameFileRuleset(built);
	const parts = built.kind === 'special-rule' ? undefined : built.game;
	if (!parts || Object.keys(parts).length === 0) return undefined;
	return { ...rulesetOf(script), ...parts };
}
