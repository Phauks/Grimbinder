/**
 * The tests a game, game mode or special rule is published with (M100): the ones the Game
 * designer keeps beside it, run once on the file being published, so Publish says how many
 * pass. A failing test never stops a publish; tests that can't be read, or are too large for the
 * Workshop, are left out and Publish says so.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { ASK_KIT, runAskTests } from '#lib/core/item-tests/ask-games.ts';
import { BLUFF_KIT, runBluffTests } from '#lib/core/item-tests/bluff-games.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import { runFileTests, testedFile } from '#lib/core/item-tests/file-tests.ts';
import { parseItemTests, type ItemTestsFile, type TestKit } from '#lib/core/item-tests/format.ts';
import { NIGHT_KIT, runNightTests } from '#lib/core/item-tests/one-night.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { PLACE_KIT, runPlaceTests } from '#lib/core/item-tests/place-games.ts';
import { QUICK_KIT, runQuickTests } from '#lib/core/item-tests/quick-games.ts';
import { runTrickTests, TRICK_KIT } from '#lib/core/item-tests/trick-games.ts';
import { ROOMS_KIT, runRoomsTests } from '#lib/core/item-tests/rooms-games.ts';
import { runWordTests, WORD_KIT } from '#lib/core/item-tests/word-games.ts';
import {
	isAskFile,
	isBluffFile,
	isPlaceFile,
	isQuickFile,
	isRoomsFile,
	isTrickFile,
	isElectionFile,
	isNightFile,
	isTableFile,
	isWordFile,
	parseModeOrRule,
	tableFileRules
} from '#lib/core/modes/index.ts';
import { knownFor } from '#lib/core/modes/games.ts';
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
	return isObject(file) && isTableFile(file) ? tableTests(file, tests) : boardTests(file, tests);
}

async function boardTests(file: unknown, tests: unknown): Promise<PublishTests> {
	const read = parseItemTests(tests);
	if (!read.file || !fitsTests(tests)) return leftOut(read);
	const data = await loadOfficialData();
	const parsed = parseModeOrRule(file, knownFor(file, new Set(data.characters.map((c) => c.id))));
	// Publish names the file's own problem; its tests have nothing to run on.
	if (!parsed.ok) return { state: 'none' };
	const built = 'mode' in parsed ? parsed.mode : 'rule' in parsed ? parsed.rule : parsed.game;
	return sent(tests, runFileTests(testedFile(built), read.file, data));
}

/** A game the app runs itself has its kind's own steps and probes, and no script to load. */
function tableTests(file: unknown, tests: unknown): PublishTests {
	const parsed = readAnyGameFile(file);
	if (!parsed.ok) return { state: 'none' };
	const { game } = parsed;
	if (isElectionFile(game))
		return kitTests(tests, ELECTION_KIT, (read) => runElectionTests(tableFileRules(game), read));
	if (isNightFile(game))
		return kitTests(tests, NIGHT_KIT, (read) => runNightTests(tableFileRules(game), read));
	if (isWordFile(game))
		return kitTests(tests, WORD_KIT, (read) => runWordTests(tableFileRules(game), read));
	if (isAskFile(game))
		return kitTests(tests, ASK_KIT, (read) => runAskTests(tableFileRules(game), read));
	if (isPlaceFile(game))
		return kitTests(tests, PLACE_KIT, (read) => runPlaceTests(tableFileRules(game), read));
	if (isBluffFile(game))
		return kitTests(tests, BLUFF_KIT, (read) => runBluffTests(tableFileRules(game), read));
	if (isQuickFile(game))
		return kitTests(tests, QUICK_KIT, (read) => runQuickTests(tableFileRules(game), read));
	if (isTrickFile(game))
		return kitTests(tests, TRICK_KIT, (read) => runTrickTests(tableFileRules(game), read));
	if (isRoomsFile(game))
		return kitTests(tests, ROOMS_KIT, (read) => runRoomsTests(tableFileRules(game), read));
	return { state: 'none' };
}

/** The tests read with their game's kit, then run. */
function kitTests<S extends string, P extends string>(
	tests: unknown,
	kit: TestKit<S, P>,
	run: (file: ItemTestsFile<S, P>) => TestResult[]
): PublishTests {
	const read = parseItemTests(tests, kit);
	return read.file && fitsTests(tests) ? sent(tests, run(read.file)) : leftOut(read);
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
