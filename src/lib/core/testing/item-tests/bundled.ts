/**
 * The tests files of the games and characters the app bundles (`*.tests.json` beside each
 * one's data in src/lib/core/data/), and the scripts they play on. Never imported by app code,
 * so no tests file reaches the app's build.
 */
import { testsContext } from '#lib/core/item-tests/context.ts';
import { testScript } from '#lib/core/testing/official-fixtures.test-support.ts';
import { committedGameData } from '../committed-data.ts';
import type { TestScript } from '#lib/core/item-tests/format.ts';
import type { ItemTestContext } from '#lib/core/item-tests/run.ts';

/** Every bundled tests file, by its path from the repo root. */
export const BUNDLED_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/data/**/*.tests.json',
	{ eager: true, import: 'default' }
);

/** Those of our own games on a board that are on the Workshop, by file name. */
export const GAME_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/testing/games/{bar-the-doors,mafia,werewolf}.tests.json',
	{ eager: true, import: 'default' }
);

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
