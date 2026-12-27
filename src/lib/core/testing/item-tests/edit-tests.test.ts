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
import { ELECTION_FORMS, type ElectionFormId } from '#lib/core/item-tests/election-forms.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import {
	entryForm,
	formOf,
	rawEntry,
	type BoardFormId,
	type EntryValues,
	type RawEntry
} from '#lib/core/item-tests/entry-forms.ts';
import {
	CARD_FORMS,
	DICE_FORMS,
	nightForms,
	type NightFormId
} from '#lib/core/item-tests/night-forms.ts';
import { NIGHT_KIT, runNightTests } from '#lib/core/item-tests/one-night.ts';
import { WORD_FORMS, type WordFormId } from '#lib/core/item-tests/word-forms.ts';
import { runWordTests, WORD_KIT } from '#lib/core/item-tests/word-games.ts';
import { parseItemTests, type TestScript } from '#lib/core/item-tests/format.ts';
import { runTestsFile } from '#lib/core/item-tests/run.ts';
import { BOARD_TESTS, bundledContext } from './bundled.ts';
import councilTests from '../games/crooked-council.tests.json' with { type: 'json' };
import countyTests from '../games/dry-county.tests.json' with { type: 'json' };
import crossedTests from '../games/crossed-wires.tests.json' with { type: 'json' };
import pieTests from '../games/pie-thief.tests.json' with { type: 'json' };
import sketchyTests from '../games/sketchy-character.tests.json' with { type: 'json' };
import sunupTests from '../games/before-sunup.tests.json' with { type: 'json' };
import imposterTests from '../games/imposter.tests.json' with { type: 'json' };
import { electionRules, nightRules, wordRules } from '../games/game-files.test-support.ts';

const FILES = Object.entries(BOARD_TESTS);
/** The election games' own tests, by their game. */
const ELECTION_FILES = [
	['crooked-council', councilTests],
	['dry-county', countyTests]
] as const;
const NIGHT_FILES = [
	['before-sunup', sunupTests],
	['pie-thief', pieTests]
] as const;
const WORD_FILES = [
	['imposter', imposterTests],
	['crossed-wires', crossedTests],
	['sketchy-character', sketchyTests]
] as const;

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
		const file = BOARD_TESTS['/src/lib/core/testing/games/bar-the-doors.tests.json'];
		const parsed = parseItemTests(file).file!;
		expect(parsed.tests.map((test) => test.steps.map(rawEntry))).toEqual(
			rawTests(file).map((test) => test.steps)
		);
	});

	it.each<[BoardFormId, EntryValues, RawEntry]>([
		['dies', { seat: 1 }, { dies: 1 }],
		['dies', { seat: 1, cause: 'execution' }, { dies: [1, 'execution'] }],
		['becomes', { seat: 1, character: 'seer' }, { becomes: [1, 'seer'] }],
		[
			'becomes',
			{ seat: 1, character: 'seer', alignment: 'vampires' },
			{ becomes: [1, 'seer', 'vampires'] }
		],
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

describe("an election game's entries as forms", () => {
	it('reads every bundled step and check into a form that writes it back the same', () => {
		expect(ELECTION_FILES.length).toBeGreaterThan(1);
		for (const [path, file] of ELECTION_FILES) {
			for (const test of rawTests(file)) {
				for (const entry of test.steps as RawEntry[]) {
					const form = formOf(entry, ELECTION_FORMS);
					expect(form, `${path}: ${JSON.stringify(entry)}`).toBeDefined();
					expect(entryForm(form!.id, ELECTION_FORMS).write(form!.values)).toEqual(entry);
				}
			}
		}
	});

	it.each<[ElectionFormId, EntryValues, RawEntry]>([
		['elect', { elected: [0, 1] }, { elect: [0, 1] }],
		['power', {}, { power: true }],
		['power', { target: 0 }, { power: 0 }],
		['veto', {}, { veto: true }],
		['vetoAnswer', { agree: false }, { vetoAnswer: false }],
		['enacted', { counts: { crooked: 3 } }, { enacted: { crooked: 3 } }],
		['deck', { top: ['fair'] }, { deck: ['fair'] }],
		['wins', { team: 'good' }, { probe: 'election.table', matches: { winner: { team: 'good' } } }],
		['goesOn', {}, { probe: 'election.table', not: true, matches: { phase: 'over' } }],
		['onTrack', { card: 'fair', count: 2 }, { probe: 'election.table', at: 'enacted.fair', is: 2 }],
		['failed', { count: 1 }, { probe: 'election.table', at: 'failed', is: 1 }],
		['leads', { seat: 3 }, { probe: 'election.table', at: 'leader', is: '@3' }],
		['leads', { seat: 'kingpin' }, { probe: 'election.table', at: 'leader', is: '@kingpin' }],
		[
			'deals',
			{ players: 7, type: 'outlaw', count: 2 },
			{ probe: 'election.deal', players: 7, matches: { outlaw: 2 } }
		]
	])('%s %o', (id, values, raw) => {
		expect(entryForm(id, ELECTION_FORMS).write(values)).toEqual(raw);
		expect(formOf(raw, ELECTION_FORMS)).toEqual({ id, values });
	});

	it.each(ELECTION_FILES)(
		'names seats by place without changing what a test comes to: %s',
		(path, raw) => {
			const file = raw as Record<string, unknown>;
			const outcomes = (tests: unknown[]) => {
				const read = parseItemTests({ ...file, tests }, ELECTION_KIT);
				expect(read.problems).toEqual([]);
				return runElectionTests(electionRules(path), read.file!).map((r) => [r.name, r.outcome]);
			};
			const tests = rawTests(file);
			expect(outcomes(tests.map((t) => byPlace(t, ELECTION_FORMS)))).toEqual(outcomes(tests));
		}
	);
});

describe("a one night game's entries as forms", () => {
	it.each(NIGHT_FILES)(
		'reads every bundled entry and writes it back the same: %s',
		(path, file) => {
			const forms = nightForms(nightRules(path));
			for (const test of rawTests(file)) {
				for (const entry of test.steps as RawEntry[]) {
					const form = formOf(entry, forms);
					expect(form, JSON.stringify(entry)).toBeDefined();
					expect(entryForm(form!.id, forms).write(form!.values)).toEqual(entry);
				}
			}
		}
	);

	it.each<[NightFormId, EntryValues, RawEntry]>([
		['centre', { centre: ['seer'] }, { centre: ['seer'] }],
		['swaps', { by: 0, cards: [1, 'centre-0'] }, { swaps: { by: 0, cards: [1, 'centre-0'] } }],
		['votes', { votes: [1, 2, 0] }, { votes: [1, 2, 0] }],
		['dies', { seat: 1 }, { probe: 'night.table', at: 'end.dead', includes: '@1' }],
		['holds', { seat: 1, type: 'seer' }, { probe: 'night.dawn', at: '@1', is: 'seer' }],
		['wins', { team: 'a' }, { probe: 'night.table', at: 'end.result.sides', includes: 'a' }],
		['noWinner', {}, { probe: 'night.table', at: 'end.result.winners', is: [] }],
		[
			'canDeal',
			{ players: 3, counts: { seer: 1 } },
			{ probe: 'night.cards', players: 3, cards: { seer: 1 }, is: null }
		]
	])('%s %o', (id, values, raw) => {
		expect(entryForm(id, CARD_FORMS).write(values)).toEqual(raw);
		expect(formOf(raw, CARD_FORMS)).toEqual({ id, values });
	});

	it.each(NIGHT_FILES)(
		'names seats by place without changing what a test comes to: %s',
		(path, raw) => {
			const rules = nightRules(path);
			const file = raw as Record<string, unknown>;
			const outcomes = (tests: unknown[]) => {
				const read = parseItemTests({ ...file, tests }, NIGHT_KIT);
				expect(read.problems).toEqual([]);
				return runNightTests(rules, read.file!).map((r) => [r.name, r.outcome]);
			};
			const tests = rawTests(file);
			expect(outcomes(tests.map((t) => byPlace(t, nightForms(rules))))).toEqual(outcomes(tests));
		}
	);

	it('gives a new player a roll and a vote, and takes both away with them', () => {
		const test = {
			cast: ['thief', 'mouse'],
			steps: [
				{
					dice: [
						[2, 5],
						[1, 1]
					]
				},
				{ votes: [1, 0] }
			]
		};
		const three = withPlayer(test, 'mouse', DICE_FORMS);
		expect(three.steps).toEqual([
			{
				dice: [
					[2, 5],
					[1, 1],
					[1, 1]
				]
			},
			{ votes: [1, 0, 0] }
		]);
		expect(withoutPlayer(three, 2, DICE_FORMS)).toEqual(test);
		expect(withoutPlayer(three, 1, DICE_FORMS)).toBeUndefined();
	});
});

describe("a secret word game's entries as forms", () => {
	it('reads every bundled step and check into a form that writes it back the same', () => {
		expect(WORD_FILES.length).toBeGreaterThan(2);
		for (const [path, file] of WORD_FILES) {
			for (const test of rawTests(file)) {
				for (const entry of test.steps as RawEntry[]) {
					const form = formOf(entry, WORD_FORMS);
					expect(form, `${path}: ${JSON.stringify(entry)}`).toBeDefined();
					expect(entryForm(form!.id, WORD_FORMS).write(form!.values)).toEqual(entry);
				}
			}
		}
	});

	it.each<[WordFormId, EntryValues, RawEntry]>([
		['clues', {}, { clues: 'all' }],
		['clues', { clues: 2 }, { clues: 2 }],
		['votedFor', {}, { votedFor: null }],
		['votedFor', { votedFor: 1 }, { votedFor: 1 }],
		['votes', { votes: [1, null, 0] }, { votes: [1, null, 0] }],
		['grid', { grid: ['apple', 'pear'] }, { grid: ['apple', 'pear'] }],
		['ends', { outcome: 'caught' }, { probe: 'word.table', at: 'end.outcome', is: 'caught' }],
		['isNow', { phase: 'guess' }, { probe: 'word.table', at: 'phase', is: 'guess' }],
		['seatWins', { seat: 1 }, { probe: 'word.winners', includes: '@1' }],
		['clueFrom', { seat: 2 }, { probe: 'word.table', at: 'now.seat', is: '@2' }],
		[
			'seesWord',
			{ seat: 0, word: 'pear' },
			{ probe: 'word.seat', seat: 0, at: 'card.word', is: 'pear' }
		],
		[
			'seesRole',
			{ seat: 2, type: 'imposter' },
			{ probe: 'word.seat', seat: 2, at: 'card.role', is: 'imposter' }
		],
		['hasPoints', { seat: 1, count: 2 }, { probe: 'word.table', at: 'points.@1', is: 2 }],
		[
			'deals',
			{ players: 7, type: 'operator', count: 5 },
			{ probe: 'word.deal', players: 7, matches: { operator: 5 } }
		]
	])('%s %o', (id, values, raw) => {
		expect(entryForm(id, WORD_FORMS).write(values)).toEqual(raw);
		expect(formOf(raw, WORD_FORMS)).toEqual({ id, values });
	});

	it.each(WORD_FILES)(
		'names seats by place without changing what a test comes to: %s',
		(path, raw) => {
			const file = raw as Record<string, unknown>;
			const outcomes = (tests: unknown[]) => {
				const read = parseItemTests({ ...file, tests }, WORD_KIT);
				expect(read.problems).toEqual([]);
				return runWordTests(wordRules(path), read.file!).map((r) => [r.name, r.outcome]);
			};
			const tests = rawTests(file);
			expect(outcomes(tests.map((t) => byPlace(t, WORD_FORMS)))).toEqual(outcomes(tests));
		}
	);

	it('gives a new player a vote and points, and the one who writes the word no vote', () => {
		const test = { cast: ['artist', 'phony'], steps: [{ votes: [1, 0] }, { points: [2, 1] }] };
		const three = withPlayer(test, 'artist', WORD_FORMS);
		expect(three.steps).toEqual([{ votes: [1, 0, 0] }, { points: [2, 1, 0] }]);
		expect(withPlayer(test, 'master', WORD_FORMS).steps).toEqual([
			{ votes: [1, 0, null] },
			{ points: [2, 1, 0] }
		]);
		expect(withoutPlayer(three, 2, WORD_FORMS)).toEqual(test);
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

	// One test per file: every bundled game's tests, run twice, take too long for one.
	it.each(FILES)(
		'names seats by place without changing what a test comes to: %s',
		(_, raw) => {
			const contextOf = (script: TestScript | undefined) => bundledContext(script);
			const file = raw as Record<string, unknown>;
			const placed = parseItemTests({ ...file, tests: rawTests(file).map((t) => byPlace(t)) });
			expect(placed.problems).toEqual([]);
			const outcomes = runTestsFile(placed.file!, contextOf).map((r) => [r.name, r.outcome]);
			const before = runTestsFile(parseItemTests(file).file!, contextOf);
			expect(outcomes).toEqual(before.map((r) => [r.name, r.outcome]));
			// Last Orders has hundreds of tests, 3 seconds of them on a quiet computer.
		},
		20_000
	);
});
