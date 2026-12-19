/**
 * The tests files of the games and characters the app bundles (`*.tests.json` beside each
 * one's data in src/lib/core/data/), and the scripts they play on. Never imported by app code,
 * so no tests file reaches the app's build.
 */
import {
	collectionScriptKey,
	collectionScripts,
	loadScript,
	SCRIPT_COLLECTIONS,
	toScript
} from '#lib/core/data/index.ts';
import { testScript } from '#lib/core/model/fixtures.test-support.ts';
import { committedGameData } from '../committed-data.ts';
import type { TestScript } from '#lib/core/item-tests/format.ts';
import type { ItemTestContext } from '#lib/core/item-tests/run.ts';

/** Every bundled tests file, by its path from the repo root. */
export const BUNDLED_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/data/**/*.tests.json',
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
	const data = committedGameData();
	if (script === undefined) return { script: testScript, data, problems: [] };
	if (Array.isArray(script)) {
		if (script.every((entry) => typeof entry === 'string')) {
			return {
				script: {
					meta: { name: 'Test script' },
					entries: script.map((id) => ({ kind: 'official' as const, id }))
				},
				data,
				problems: []
			};
		}
		// A custom character is its script entry, read as the app reads a script file.
		const loaded = loadScript([{ id: '_meta', name: 'Test script' }, ...script], data);
		if (!loaded.script) throw new Error('the test script did not load');
		return {
			script: toScript(loaded.script),
			data,
			problems: loaded.problems.map((p) => p.message)
		};
	}
	const found = SCRIPT_COLLECTIONS.flatMap(collectionScripts).find(
		(s) => collectionScriptKey(s) === script
	);
	if (!found) throw new Error(`no bundled script "${script}"`);
	const loaded = loadScript(found.json, data);
	if (!loaded.script) throw new Error(`the script "${script}" did not load`);
	return {
		script: toScript(loaded.script),
		data,
		problems: loaded.problems.map((p) => p.message)
	};
}
