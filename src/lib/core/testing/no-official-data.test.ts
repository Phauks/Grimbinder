/**
 * The app holds together with no official characters at all (Trevor, 2026-12-22: "We are in the
 * process of removing BOTC content"): every game that brings its own characters loads, and its
 * own tests pass, on empty `roles.json`, `jinxes.json` and `nightsheet.json`. The screens are
 * checked the same way in e2e/no-official-data.e2e.ts.
 */
import { describe, expect, it } from 'vitest';
import {
	collectionScriptKey,
	collectionScripts,
	loadScript,
	SCRIPT_COLLECTIONS
} from '#lib/core/data/index.ts';
import { loadGameData } from '#lib/core/data/game-data.ts';
import { NIGHT_MARKERS } from '#lib/core/data/types.ts';
import { testsContext } from '#lib/core/item-tests/context.ts';
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import { runTestsFile } from '#lib/core/item-tests/run.ts';
import { BUNDLED_TESTS } from './item-tests/bundled.ts';

const nothing = loadGameData({
	roles: [],
	jinxes: [],
	nightsheet: { firstNight: [...NIGHT_MARKERS], otherNight: [...NIGHT_MARKERS] }
});

/** Bundled scripts whose entries carry their own characters, not official ids. */
const ownCharacters = SCRIPT_COLLECTIONS.flatMap(collectionScripts).filter((script) =>
	script.json.every(
		(entry) => typeof entry === 'object' && entry !== null && ('team' in entry || isMeta(entry))
	)
);

function isMeta(entry: object): boolean {
	return (entry as { id?: unknown }).id === '_meta';
}

describe('with no official characters', () => {
	it('finds the games that bring their own', () => {
		expect(ownCharacters.length).toBeGreaterThan(0);
	});

	it.each(ownCharacters.map((s) => [collectionScriptKey(s), s] as const))(
		'%s loads whole',
		(_, script) => {
			const { script: loaded, problems } = loadScript(script.json, nothing);
			expect(problems).toEqual([]);
			expect(loaded?.characters).toHaveLength(
				script.json.filter((e) => !isMeta(e as object)).length
			);
		}
	);

	// Without one, a step's place is guessed from the official characters most like it.
	it.each(ownCharacters.map((s) => [collectionScriptKey(s), s] as const))(
		'%s says where each night step goes',
		(_, script) => {
			const guessed = (loadScript(script.json, nothing).script?.characters ?? []).flatMap((c) => [
				...(c.firstNightReminder && !c.rules?.nightOrder?.first ? [`${c.id} first`] : []),
				...(c.otherNightReminder && !c.rules?.nightOrder?.other ? [`${c.id} other`] : [])
			]);
			expect(guessed).toEqual([]);
		}
	);

	for (const [path, json] of Object.entries(BUNDLED_TESTS)) {
		if (!path.includes('/data/ruleset/')) continue;
		const { file } = parseItemTests(json);
		it.each(file!.tests.filter((t) => !t.waits).map((t) => [t.name, t] as const))(
			`${path.split('/').pop()}: %s`,
			(_, test) => {
				const [result] = runTestsFile({ ...file!, tests: [test] }, (script) => {
					if (script === undefined) throw new Error('the test names no script');
					return testsContext(script, nothing, { meta: { name: '' }, entries: [] });
				});
				expect(result.failures.map((f) => f.message)).toEqual([]);
			}
		);
	}
});
