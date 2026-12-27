/**
 * The tests files of our own games on a board, and the scripts they play on. Never imported by app code,
 * so no tests file reaches the app's build.
 */
import { testsContext } from '#lib/core/item-tests/context.ts';
import { testScript } from '#lib/core/model/fixtures.test-support.ts';
import { testGameData } from '../game-data.ts';
import type { TestScript } from '#lib/core/item-tests/format.ts';
import type { ItemTestContext } from '#lib/core/item-tests/run.ts';

/** Every tests file of a game on a board, by its path from the repo root. */
export const BOARD_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/testing/games/{last-orders,bar-the-doors,mafia,werewolf}.tests.json',
	{ eager: true, import: 'default' }
);

const contexts = new Map<string, ItemTestContext>();

/**
 * What a test plays on: a Library script by id, a script of the characters listed, or the test
 * script when none is named, loaded with the app's game data.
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
	return testsContext(script, testGameData(), testScript);
}
