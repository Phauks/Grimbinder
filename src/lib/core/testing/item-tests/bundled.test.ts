/**
 * Runs every bundled game's own tests (`bundled.ts`): one block per tests file, one test per
 * entry, so a failure names the game and the test. A test with `waits` is expected to fail
 * until the engine gains what it waits on.
 */
import { describe, expect, it } from 'vitest';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { BUNDLED_TESTS, bundledContext } from './bundled.ts';
import { parseItemTests } from './format.ts';
import { runItemTest } from './run.ts';

it('finds the bundled tests files', () => {
	expect(Object.keys(BUNDLED_TESTS).length).toBeGreaterThan(0);
});

for (const [path, json] of Object.entries(BUNDLED_TESTS)) {
	const { file, problems } = parseItemTests(json);
	const context = file ? bundledContext(file.script) : undefined;
	const game = context ? rulesetOf(context.script).name : path;

	describe(`${game} (${path.replace('/src/lib/core/data/', '')})`, () => {
		it('is a tests file the engine can read', () => {
			expect(problems).toEqual([]);
		});

		for (const test of file?.tests ?? []) {
			(test.waits ? it.fails : it)(test.name, () => {
				expect(runItemTest(test, context!)).toEqual([]);
			});
		}
	});
}
