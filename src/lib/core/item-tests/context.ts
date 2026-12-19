/**
 * What a tests file's tests play on (`run.ts`): the script a test names, loaded as the app
 * loads a script file, with the game being tested laid over it. One loader for Vitest (the
 * committed data, `testing/item-tests/bundled.ts`) and the Game designer (the app's loaded
 * data), so a test gives the same answer in both.
 */
import {
	collectionScriptKey,
	collectionScripts,
	loadScript,
	SCRIPT_COLLECTIONS,
	toScript,
	type GameData,
	type Script
} from '#lib/core/data/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { TestScript } from './format.ts';
import type { ItemTestContext } from './run.ts';

/**
 * A bundled script by id, a script of the characters listed (an id, or a custom character's
 * script entry), or `fallback` when none is named.
 */
export function testsContext(
	script: TestScript | undefined,
	data: GameData,
	fallback: Script
): ItemTestContext {
	if (script === undefined) return { script: fallback, data, problems: [] };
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

/** The context with `game` as the game its script plays, as a script's `_meta.game` names one. */
export function playingGame(context: ItemTestContext, game: Ruleset): ItemTestContext {
	const meta = { name: '', ...context.script.meta, game };
	return { ...context, script: { ...context.script, meta } };
}
