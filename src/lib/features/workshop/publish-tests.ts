/**
 * The tests a game, game mode or special rule is published with (M100): the ones the Game
 * designer keeps beside it, run once on the file being published, so Publish says how many
 * pass. A failing test never stops a publish; tests that can't be read, or are too large for the
 * Workshop, are left out and Publish says so.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import { runFileTests, testedFile } from '#lib/core/item-tests/file-tests.ts';
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { electionFileRules, isElectionFile, parseModeOrRule } from '#lib/core/modes/index.ts';
import { readAnyGameFile } from '#lib/core/modes/kept-files.ts';
import { fitsTests } from '#lib/core/workshop/workshop.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';

export type PublishTests =
	| { state: 'none' }
	/** Left out: why they can't be read, or no reason when they are too large. */
	| { state: 'left-out'; problem?: string }
	| { state: 'sent'; tests: unknown; passing: number; total: number };

export async function testsToPublish(file: unknown, tests: unknown): Promise<PublishTests> {
	if (tests === undefined) return { state: 'none' };
	return isObject(file) && isElectionFile(file)
		? electionTests(file, tests)
		: boardTests(file, tests);
}

async function boardTests(file: unknown, tests: unknown): Promise<PublishTests> {
	const read = parseItemTests(tests);
	if (!read.file || !fitsTests(tests)) return leftOut(read);
	const data = await loadOfficialData();
	const parsed = parseModeOrRule(file, new Set(data.characters.map((c) => c.id)));
	// Publish names the file's own problem; its tests have nothing to run on.
	if (!parsed.ok) return { state: 'none' };
	const built = 'mode' in parsed ? parsed.mode : 'rule' in parsed ? parsed.rule : parsed.game;
	return sent(tests, runFileTests(testedFile(built), read.file, data));
}

/** A game of elections has steps and probes of its own, and no script or characters to load. */
function electionTests(file: unknown, tests: unknown): PublishTests {
	const read = parseItemTests(tests, ELECTION_KIT);
	if (!read.file || !fitsTests(tests)) return leftOut(read);
	const parsed = readAnyGameFile(file);
	if (!parsed.ok || !isElectionFile(parsed.game)) return { state: 'none' };
	return sent(tests, runElectionTests(electionFileRules(parsed.game), read.file));
}

/** Tests that can't be read say why; ones too large for the Workshop have no problem to name. */
const leftOut = ({ problems }: { problems: string[] }): PublishTests =>
	problems.length ? { state: 'left-out', problem: problems[0] } : { state: 'left-out' };

const sent = (tests: unknown, results: TestResult[]): PublishTests => ({
	state: 'sent',
	tests,
	passing: results.filter((r) => r.outcome !== 'fail').length,
	total: results.length
});
