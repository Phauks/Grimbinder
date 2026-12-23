/**
 * The tests files of the games and characters the app bundles (`*.tests.json` beside each
 * one's data in src/lib/core/data/), and the scripts they play on. Never imported by app code,
 * so no tests file reaches the app's build.
 */
import { NIGHT_GAMES, type NightRules } from '#lib/core/one-night/rules.ts';
import { ASK_GAMES, type AskRules } from '#lib/core/word-games/ask-rules.ts';
import { BLUFF_GAMES, type BluffRules } from '#lib/core/word-games/bluff-rules.ts';
import { PLACE_GAMES, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
import { QUICK_GAMES, type QuickRules } from '#lib/core/word-games/quick-rules.ts';
import { WORD_GAMES, type WordRules } from '#lib/core/word-games/rules.ts';
import { ROOMS_GAMES, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
import { electionRules, type ElectionRules } from '#lib/core/elections/rules.ts';
import { testsContext } from '#lib/core/item-tests/context.ts';
import { testScript } from '#lib/core/model/fixtures.test-support.ts';
import { committedGameData } from '../committed-data.ts';
import type { TestScript } from '#lib/core/item-tests/format.ts';
import type { ItemTestContext } from '#lib/core/item-tests/run.ts';

/** Every bundled tests file, by its path from the repo root. */
export const BUNDLED_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/data/**/*.tests.json',
	{ eager: true, import: 'default' }
);

const gameId = (path: string) => /\/ruleset\/(.+)\.tests\.json$/.exec(path)?.[1] ?? '';

/** The rules of the game of elections a tests file is beside; nothing for any other file. */
export const electionOf = (path: string): ElectionRules | undefined => electionRules(gameId(path));

/** The rules of the one night game a tests file is beside; nothing for any other file. */
export const nightOf = (path: string): NightRules | undefined =>
	NIGHT_GAMES.find((game) => game.id === gameId(path));

/** The rules of the secret word game a tests file is beside; nothing for any other file. */
export const wordOf = (path: string): WordRules | undefined =>
	WORD_GAMES.find((game) => game.id === gameId(path));

/** The rules of the game of questions a tests file is beside; nothing for any other file. */
export const askOf = (path: string): AskRules | undefined =>
	ASK_GAMES.find((game) => game.id === gameId(path));

/** The rules of the game of places a tests file is beside; nothing for any other file. */
export const placeOf = (path: string): PlaceRules | undefined =>
	PLACE_GAMES.find((game) => game.id === gameId(path));

/** The rules of the game of made-up answers a tests file is beside; nothing for any other file. */
export const bluffOf = (path: string): BluffRules | undefined =>
	BLUFF_GAMES.find((game) => game.id === gameId(path));

/** The rules of the quick guessing game a tests file is beside; nothing for any other file. */
export const quickOf = (path: string): QuickRules | undefined =>
	QUICK_GAMES.find((game) => game.id === gameId(path));

/** The rules of the game of two rooms a tests file is beside; nothing for any other file. */
export const roomsOf = (path: string): RoomsRules | undefined =>
	ROOMS_GAMES.find((game) => game.id === gameId(path));

const TABLE_RULES = [electionOf, nightOf, wordOf, askOf, placeOf, bluffOf, quickOf, roomsOf];

/**
 * The tests files of characters and of games played on the board. The games the
 * app runs itself have steps and probes of their own (`ELECTION_KIT`, `NIGHT_KIT`, `WORD_KIT`,
 * `ASK_KIT`, `PLACE_KIT`, `BLUFF_KIT`, `QUICK_KIT`, `ROOMS_KIT`), so their files are apart.
 */
export const BOARD_TESTS: Record<string, unknown> = Object.fromEntries(
	Object.entries(BUNDLED_TESTS).filter(([path]) => !TABLE_RULES.some((rulesOf) => rulesOf(path)))
);

const testsOf = (rulesOf: (path: string) => unknown): Record<string, unknown> =>
	Object.fromEntries(Object.entries(BUNDLED_TESTS).filter(([path]) => rulesOf(path)));

/** The tests files of each kind of game the app runs itself. */
export const ELECTION_TESTS = testsOf(electionOf);
export const NIGHT_TESTS = testsOf(nightOf);
export const WORD_TESTS = testsOf(wordOf);
export const ASK_TESTS = testsOf(askOf);
export const PLACE_TESTS = testsOf(placeOf);
export const BLUFF_TESTS = testsOf(bluffOf);
export const QUICK_TESTS = testsOf(quickOf);
export const ROOMS_TESTS = testsOf(roomsOf);

const contexts = new Map<string, ItemTestContext>();

/**
 * What a test plays on: a bundled script by id, a script of the characters listed, or the test
 * script when none is named, loaded with the committed game data.
 */
export function bundledContext(script?: TestScript): ItemTestContext {
	const key = JSON.stringify(script ?? null);
	let context = contexts.get(key);
	if (!context) {
		context = loadContext(script);
		contexts.set(key, context);
	}
	return context;
}

function loadContext(script?: TestScript): ItemTestContext {
	return testsContext(script, committedGameData(), testScript);
}
