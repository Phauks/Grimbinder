/**
 * Runs every bundled tests file (`bundled.ts`): one block per file, one test per entry, so a
 * failure names the file and the test. A test with `waits` is expected to fail until the
 * engine gains what it waits on.
 */
import { describe, expect, it } from 'vitest';
import { BUNDLED_TESTS, bundledContext } from './bundled.ts';
import { parseItemTests, type ItemTestsFile, type ReadTests } from '#lib/core/item-tests/format.ts';
import { runTestsFile, type TestResult } from '#lib/core/item-tests/run.ts';

it('finds the bundled tests files', () => {
	expect(Object.keys(BUNDLED_TESTS).length).toBeGreaterThan(0);
});

for (const [path, json] of Object.entries(BUNDLED_TESTS)) {
	const name = path.replace('/src/lib/core/data/', '');
	runs(name, parseItemTests(json), (file) => runTestsFile(file, bundledContext));
}

function runs(
	name: string,
	{ file, problems }: ReadTests,
	run: (file: ItemTestsFile) => TestResult[]
) {
	describe(name, () => {
		it('is a tests file the engine can read', () => {
			expect(problems).toEqual([]);
		});

		for (const test of file?.tests ?? []) {
			(test.waits ? it.fails : it)(test.name, () => {
				const [result] = run({ ...file!, tests: [test] });
				expect(result.failures.map((f) => f.message)).toEqual([]);
			});
		}
	});
}
