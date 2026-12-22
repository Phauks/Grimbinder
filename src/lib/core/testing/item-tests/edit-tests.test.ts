import { describe, expect, it } from 'vitest';
import {
	byPlace,
	rawTests,
	withCharacter,
	withEntry,
	withNewTest,
	withoutPlayer,
	withPlayer,
	withTest,
	type RawTest
} from '#lib/core/item-tests/edit-tests.ts';
import {
	entryForm,
	formOf,
	rawEntry,
	type EntryFormId,
	type EntryValues,
	type RawEntry
} from '#lib/core/item-tests/entry-forms.ts';
import { parseItemTests, type TestScript } from '#lib/core/item-tests/format.ts';
import { runTestsFile } from '#lib/core/item-tests/run.ts';
import { BUNDLED_TESTS, bundledContext } from './bundled.ts';

const FILES = Object.entries(BUNDLED_TESTS);

describe("a test's entries as forms", () => {
	it('reads every bundled step and check into a form that writes it back the same', () => {
		for (const [path, file] of FILES) {
			for (const test of rawTests(file)) {
				for (const entry of test.steps as RawEntry[]) {
					const form = formOf(entry);
					expect(form, `${path}: ${JSON.stringify(entry)}`).toBeDefined();
					expect(entryForm(form!.id).write(form!.values)).toEqual(entry);
				}
			}
		}
	});

	it('writes the entry a parsed file holds as the file had it', () => {
		const file = BUNDLED_TESTS['/src/lib/core/data/ruleset/werewolf.tests.json'];
		const parsed = parseItemTests(file).file!;
		expect(parsed.tests.map((test) => test.steps.map(rawEntry))).toEqual(
			rawTests(file).map((test) => test.steps)
		);
	});

	it.each<[EntryFormId, EntryValues, RawEntry]>([
		['dies', { seat: 1 }, { dies: 1 }],
		['dies', { seat: 1, cause: 'execution' }, { dies: [1, 'execution'] }],
		['becomes', { seat: 1, character: 'seer' }, { becomes: [1, 'seer'] }],
		['alive', { seat: 2, state: 'dead' }, { probe: 'game.at', path: 'seats.@2.dead', is: true }],
		['wins', { team: 'evil' }, { probe: 'game.ends', includes: { winner: 'evil' } }],
		['goesOn', {}, { probe: 'game.ends', is: [] }],
		[
			'wakes',
			{ character: 'seer', night: 'first', wakes: 'no' },
			{ probe: 'night.steps', night: 'first', contains: 'seer', not: true }
		],
		[
			'deals',
			{ players: 7, type: 'werewolf', count: 2 },
			{ probe: 'setup.counts', players: 7, matches: { werewolf: 2 } }
		],
		[
			'probe',
			{ probe: 'typeOf', 'arg.seat': 0, expect: 'isNot', value: 'seer' },
			{ probe: 'typeOf', seat: 0, not: true, is: 'seer' }
		]
	])('%s %o', (id, values, raw) => {
		expect(entryForm(id).write(values)).toEqual(raw);
		expect(formOf(raw)).toEqual({ id, values });
	});
});

describe('editing a tests file', () => {
	const town = ['werewolf', 'seer', 'villager', 'villager', 'villager'];
	const test: RawTest = {
		name: 'A lynch',
		cast: town,
		steps: [
			{ nominate: [2, 'werewolf'] },
			{ probe: 'day.votesNeeded', is: 3 },
			{ do: { type: 'MarkDead', seatId: '@4' } },
			{ probe: 'game.at', path: 'seats.@4.dead', is: true }
		]
	};

	it('starts a file with its first test and the script it plays on, and ends it with the last', () => {
		const file = withNewTest(undefined, test, 'classic-werewolf');
		expect(file).toEqual({ script: 'classic-werewolf', tests: [test] });
		expect(withNewTest({ script: 'mine', tests: [test] }, test, 'x')).toEqual({
			script: 'mine',
			tests: [test, test]
		});
		expect(withTest(file, 0, undefined)).toBeUndefined();
	});

	it('adds a step after the last step and a check at the end', () => {
		const checked = { name: 'x', cast: town, steps: [{ probe: 'game.ends', is: [] }] };
		expect(withEntry(checked, undefined, { dies: 0 }).steps).toEqual([
			{ dies: 0 },
			{ probe: 'game.ends', is: [] }
		]);
		const added = withEntry(test, undefined, { dusk: true }).steps as RawEntry[];
		expect(added.map((e) => Object.keys(e)[0])).toEqual([
			'nominate',
			'probe',
			'do',
			'dusk',
			'probe'
		]);
		expect(withEntry(test, 1, undefined).steps).toHaveLength(3);
	});

	it('keeps every seat right when a player leaves or changes character', () => {
		const left = withoutPlayer(test, 1)!;
		expect(left.cast).toEqual(['werewolf', 'villager', 'villager', 'villager']);
		expect(left.steps).toEqual([
			{ nominate: [1, 0] },
			{ probe: 'day.votesNeeded', is: 3 },
			{ do: { type: 'MarkDead', seatId: '@3' } },
			{ probe: 'game.at', path: 'seats.@3.dead', is: true }
		]);
		expect(withoutPlayer(test, 4)).toBeUndefined();
		// The Werewolf the nomination named by character is still the first seat.
		expect((withCharacter(test, 0, 'seer').steps as RawEntry[])[0]).toEqual({ nominate: [2, 0] });
		expect(withPlayer({ name: 'x', steps: [] }, 'seer').cast).toEqual(['seer']);
	});

	it('names seats by place without changing what a test comes to', () => {
		const contextOf = (script: TestScript | undefined) => bundledContext(script);
		for (const [path, raw] of FILES) {
			const file = raw as Record<string, unknown>;
			const placed = parseItemTests({ ...file, tests: rawTests(file).map(byPlace) });
			expect(placed.problems, path).toEqual([]);
			const outcomes = runTestsFile(placed.file!, contextOf).map((r) => [r.name, r.outcome]);
			const before = runTestsFile(parseItemTests(file).file!, contextOf);
			expect(outcomes, path).toEqual(before.map((r) => [r.name, r.outcome]));
		}
	}, 20_000); // Every tests file, twice: about 3 seconds alone, slower beside the rest of the suite.
});
