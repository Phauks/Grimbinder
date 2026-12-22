/**
 * The tests a game, game mode or special rule is published with (M100): the ones the Game
 * designer keeps beside it, run once on the file being published, so Publish says how many
 * pass. A failing test never stops a publish; tests that can't be read, or are too large for the
 * Workshop, are left out and Publish says so.
 */
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import { runFileTests, testedFile } from '#lib/core/item-tests/file-tests.ts';
import { parseModeOrRule } from '#lib/core/modes/index.ts';
import { fitsTests } from '#lib/core/workshop/workshop.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';

export type PublishTests =
	| { state: 'none' }
	/** Left out: why they can't be read, or no reason when they are too large. */
	| { state: 'left-out'; problem?: string }
	| { state: 'sent'; tests: unknown; passing: number; total: number };

export async function testsToPublish(file: unknown, tests: unknown): Promise<PublishTests> {
	if (tests === undefined) return { state: 'none' };
	const read = parseItemTests(tests);
	if (!read.file) return { state: 'left-out', problem: read.problems[0] };
	if (!fitsTests(tests)) return { state: 'left-out' };
	const data = await loadOfficialData();
	const parsed = parseModeOrRule(file, new Set(data.characters.map((c) => c.id)));
	// Publish names the file's own problem; its tests have nothing to run on.
	if (!parsed.ok) return { state: 'none' };
	const built = 'mode' in parsed ? parsed.mode : 'rule' in parsed ? parsed.rule : parsed.game;
	const results = runFileTests(testedFile(built), read.file, data);
	return {
		state: 'sent',
		tests,
		passing: results.filter((r) => r.outcome !== 'fail').length,
		total: results.length
	};
}
