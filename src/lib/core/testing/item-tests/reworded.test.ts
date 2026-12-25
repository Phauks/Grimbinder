/**
 * A character's rules decide what it does, never the words of its ability (Trevor, 2026-10-22:
 * "Character rules are data"), so a reworded or translated ability plays the same: the bundled
 * characters' tests pass with every ability's text taken away.
 */
import { describe, expect, it } from 'vitest';
import { parseItemTests, type TestScript } from '#lib/core/item-tests/format.ts';
import { testsContext } from '#lib/core/item-tests/context.ts';
import { runTestsFile } from '#lib/core/item-tests/run.ts';
import { testScript } from '#lib/core/testing/official-fixtures.test-support.ts';
import type { GameData } from '#lib/core/data/index.ts';
import { committedGameData } from '../committed-data.ts';
import { BUNDLED_TESTS } from './bundled.ts';

const data = withoutWords(committedGameData());

function withoutWords(official: GameData): GameData {
	const characters = official.characters.map((c) => ({ ...c, ability: '' }));
	return { ...official, characters, byId: new Map(characters.map((c) => [c.id, c])) };
}

const context = (script?: TestScript) => testsContext(script, data, testScript);

describe('with no ability text', () => {
	for (const [path, json] of Object.entries(BUNDLED_TESTS)) {
		if (!path.includes('/data/rules/')) continue;
		const { file } = parseItemTests(json);
		it(`${path.split('/').pop()} passes`, () => {
			const tests = file!.tests.filter((t) => !t.waits);
			const failed = runTestsFile({ ...file!, tests }, context)
				.filter((r) => r.failures.length > 0)
				.map((r) => `${r.name}: ${r.failures[0].message}`);
			expect(failed).toEqual([]);
		});
	}
});
