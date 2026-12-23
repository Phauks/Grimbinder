/**
 * Runs every bundled tests file (`bundled.ts`): one block per file, one test per entry, so a
 * failure names the file and the test. A test with `waits` is expected to fail until the
 * engine gains what it waits on.
 */
import { describe, expect, it } from 'vitest';
import {
	askOf,
	bluffOf,
	BUNDLED_TESTS,
	bundledContext,
	electionOf,
	nightOf,
	placeOf,
	quickOf,
	roomsOf,
	wordOf
} from './bundled.ts';
import { ASK_KIT, runAskTests } from '#lib/core/item-tests/ask-games.ts';
import { BLUFF_KIT, runBluffTests } from '#lib/core/item-tests/bluff-games.ts';
import { QUICK_KIT, runQuickTests } from '#lib/core/item-tests/quick-games.ts';
import { ROOMS_KIT, runRoomsTests } from '#lib/core/item-tests/rooms-games.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import { NIGHT_KIT, runNightTests } from '#lib/core/item-tests/one-night.ts';
import { PLACE_KIT, runPlaceTests } from '#lib/core/item-tests/place-games.ts';
import { runWordTests, WORD_KIT } from '#lib/core/item-tests/word-games.ts';
import { parseItemTests, type ItemTestsFile, type ReadTests } from '#lib/core/item-tests/format.ts';
import { runTestsFile, type TestResult } from '#lib/core/item-tests/run.ts';

it('finds the bundled tests files', () => {
	expect(Object.keys(BUNDLED_TESTS).length).toBeGreaterThan(0);
});

for (const [path, json] of Object.entries(BUNDLED_TESTS)) {
	const name = path.replace('/src/lib/core/data/', '');
	const election = electionOf(path);
	const night = nightOf(path);
	const word = wordOf(path);
	const ask = askOf(path);
	const place = placeOf(path);
	const bluff = bluffOf(path);
	const quick = quickOf(path);
	const rooms = roomsOf(path);
	if (election)
		runs(name, parseItemTests(json, ELECTION_KIT), (file) => runElectionTests(election, file));
	else if (night) runs(name, parseItemTests(json, NIGHT_KIT), (file) => runNightTests(night, file));
	else if (word) runs(name, parseItemTests(json, WORD_KIT), (file) => runWordTests(word, file));
	else if (ask) runs(name, parseItemTests(json, ASK_KIT), (file) => runAskTests(ask, file));
	else if (place) runs(name, parseItemTests(json, PLACE_KIT), (file) => runPlaceTests(place, file));
	else if (bluff) runs(name, parseItemTests(json, BLUFF_KIT), (file) => runBluffTests(bluff, file));
	else if (quick) runs(name, parseItemTests(json, QUICK_KIT), (file) => runQuickTests(quick, file));
	else if (rooms) runs(name, parseItemTests(json, ROOMS_KIT), (file) => runRoomsTests(rooms, file));
	else runs(name, parseItemTests(json), (file) => runTestsFile(file, bundledContext));
}

function runs<S extends string, P extends string>(
	name: string,
	{ file, problems }: ReadTests<S, P>,
	run: (file: ItemTestsFile<S, P>) => TestResult[]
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
