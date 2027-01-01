import { describe, expect, it } from 'vitest';
import { ASK_FORMS, askPartOf, type AskFormId } from '#lib/core/item-tests/ask-forms.ts';
import { ASK_KIT, runAskTests } from '#lib/core/item-tests/ask-games.ts';
import { BLUFF_FORMS, bluffPartOf, type BluffFormId } from '#lib/core/item-tests/bluff-forms.ts';
import { BLUFF_KIT, runBluffTests } from '#lib/core/item-tests/bluff-games.ts';
import { byPlace, rawTests, withoutPlayer, withPlayer } from '#lib/core/item-tests/edit-tests.ts';
import {
	entryForm,
	formOf,
	rawEntry,
	type EntryValues,
	type FormKit,
	type RawEntry
} from '#lib/core/item-tests/entry-forms.ts';
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import { PLACE_FORMS, placePartOf, type PlaceFormId } from '#lib/core/item-tests/place-forms.ts';
import { PLACE_KIT, runPlaceTests } from '#lib/core/item-tests/place-games.ts';
import { QUICK_FORMS, quickPartOf, type QuickFormId } from '#lib/core/item-tests/quick-forms.ts';
import { QUICK_KIT, runQuickTests } from '#lib/core/item-tests/quick-games.ts';
import { ROOMS_FORMS, roomsPartOf, type RoomsFormId } from '#lib/core/item-tests/rooms-forms.ts';
import { ROOMS_KIT, runRoomsTests } from '#lib/core/item-tests/rooms-games.ts';
import { TRICK_FORMS, trickPartOf, type TrickFormId } from '#lib/core/item-tests/trick-forms.ts';
import { runTrickTests, TRICK_KIT } from '#lib/core/item-tests/trick-games.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import heartsTests from '../games/hearts.tests.json' with { type: 'json' };
import leadingTests from '../games/leading-question.tests.json' with { type: 'json' };
import moonwordTests from '../games/moonword.tests.json' with { type: 'json' };
import placeTests from '../games/out-of-place.tests.json' with { type: 'json' };
import cabinsTests from '../games/two-cabins.tests.json' with { type: 'json' };
import hatTests from '../games/under-your-hat.tests.json' with { type: 'json' };
import foolsGoldTests from '../games/fools-gold.tests.json' with { type: 'json' };
import {
	askRules,
	goldRules,
	heartsRules,
	placeRules,
	quickRules,
	roomsRules
} from '../games/game-files.test-support.ts';

const ASK_TESTS = { 'leading-question': leadingTests, moonword: moonwordTests };
const PLACE_TESTS = { 'out-of-place': placeTests };
const QUICK_TESTS = { 'under-your-hat': hatTests };
const BLUFF_TESTS = { 'fools-gold': foolsGoldTests };
const ROOMS_TESTS = { 'two-cabins': cabinsTests };
const TRICK_TESTS = { hearts: heartsTests };

/** Every tests file of the six kinds, with its forms and what runs it. */
type Run = (json: unknown) => { problems: readonly string[]; results?: TestResult[] };
const FILES: [path: string, file: unknown, forms: FormKit, run: Run][] = [
	...Object.entries(ASK_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		ASK_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, ASK_KIT);
			return {
				problems,
				results: read && runAskTests(askRules(path as keyof typeof ASK_TESTS), read)
			};
		}
	]),
	...Object.entries(PLACE_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		PLACE_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, PLACE_KIT);
			return { problems, results: read && runPlaceTests(placeRules(), read) };
		}
	]),
	...Object.entries(QUICK_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		QUICK_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, QUICK_KIT);
			return { problems, results: read && runQuickTests(quickRules(), read) };
		}
	]),
	...Object.entries(BLUFF_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		BLUFF_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, BLUFF_KIT);
			return { problems, results: read && runBluffTests(goldRules(), read) };
		}
	]),
	...Object.entries(ROOMS_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		ROOMS_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, ROOMS_KIT);
			return { problems, results: read && runRoomsTests(roomsRules(), read) };
		}
	]),
	...Object.entries(TRICK_TESTS).map(([path, file]): (typeof FILES)[number] => [
		path,
		file,
		TRICK_FORMS,
		(json) => {
			const { file: read, problems } = parseItemTests(json, TRICK_KIT);
			return { problems, results: read && runTrickTests(heartsRules(), read) };
		}
	])
];

describe("a word game's entries as forms", () => {
	it('covers every kind', () => {
		expect(FILES.length).toBeGreaterThan(4);
	});

	it.each(FILES)('reads every entry and writes it back the same: %s', (_path, file, forms) => {
		for (const test of rawTests(file)) {
			for (const entry of test.steps as RawEntry[]) {
				const form = formOf(entry, forms);
				expect(form, JSON.stringify(entry)).toBeDefined();
				expect(entryForm(form!.id, forms).write(form!.values)).toEqual(entry);
			}
		}
	});

	it.each(FILES)(
		'names seats by place without changing what a test comes to: %s',
		(_path, file, forms, run) => {
			const outcomes = (tests: unknown[]) => {
				const { problems, results } = run({ ...(file as object), tests });
				expect(problems).toEqual([]);
				return results!.map((r) => [r.name, r.outcome]);
			};
			const tests = rawTests(file);
			expect(outcomes(tests.map((t) => byPlace(t, forms)))).toEqual(outcomes(tests));
		}
	);

	type Case<Id> = [Id, EntryValues, RawEntry];
	const ASK: Case<AskFormId>[] = [
		['found', {}, { found: true }],
		['found', { found: 1 }, { found: 1 }],
		['answers', { answers: ['yes', 'soClose'] }, { answers: ['yes', 'soClose'] }],
		['judged', { judged: [true, null] }, { judged: [true, null] }],
		['votes', { votes: [1, null] }, { votes: [1, null] }],
		['ends', { outcome: 'lost' }, { probe: 'ask.table', at: 'end.outcome', is: 'lost' }],
		['sideWins', { team: 'a' }, { probe: 'ask.table', at: 'end.winner', is: 'a' }],
		['seatWins', { seat: 1 }, { probe: 'ask.winners', includes: '@1' }],
		['isNamed', { seat: 1 }, { probe: 'ask.table', at: 'end.named', is: '@1' }],
		['mayName', { seat: 2 }, { probe: 'ask.table', at: 'offered', includes: '@2' }],
		[
			'seesWord',
			{ seat: 0, word: 'apple' },
			{ probe: 'ask.seat', seat: 0, at: 'card.word', is: 'apple' }
		],
		[
			'deals',
			{ players: 7, type: 'seer', count: 1 },
			{ probe: 'ask.deal', players: 7, matches: { seer: 1 } }
		]
	];
	const PLACE: Case<PlaceFormId>[] = [
		['accuses', { by: 1, accused: 'spy' }, { accuses: [1, 'spy'] }],
		['votes', { agree: [true, null, null] }, { votes: [true, null, null] }],
		['hasPoints', { seat: 1, count: 2 }, { probe: 'place.table', at: 'points.@1', is: 2 }],
		['mayAsk', { seat: 1 }, { probe: 'place.table', at: 'mayAsk', includes: '@1' }],
		['canPlay', { players: 2, can: false }, { probe: 'place.starts', players: 2, is: false }]
	];
	const QUICK: Case<QuickFormId>[] = [
		['marks', { marks: 1 }, { marks: 0 }],
		['leads', { seat: 1 }, { probe: 'quick.table', at: 'leaders', includes: '@1' }],
		['gotWords', { count: 2 }, { probe: 'quick.table', at: 'got', is: 2 }],
		['guessesNow', { seat: 0 }, { probe: 'quick.table', at: 'turn', is: '@0' }]
	];
	const BLUFF: Case<BluffFormId>[] = [
		['answers', { seat: 1, answer: 'a fib' }, { answers: { seat: 1, text: 'a fib' } }],
		['nextTurn', { honest: 2 }, { nextTurn: 2 }],
		['usualTurns', { players: 5, count: 2 }, { probe: 'bluff.turns', players: 5, is: 2 }],
		['ends', { outcome: 'stopped' }, { probe: 'bluff.table', at: 'outcome', is: 'stopped' }]
	];
	const ROOMS: Case<RoomsFormId>[] = [
		['points', { seat: 0, pointsTo: 2 }, { points: { seat: 0, at: 2 } }],
		['predicts', { seat: 1, team: 'a' }, { predicts: { seat: 1, side: 'a' } }],
		['inRoom', { seat: 1, room: 2 }, { probe: 'rooms.table', at: 'rooms.@1', is: 1 }],
		['isRound', { round: 1 }, { probe: 'rooms.table', at: 'round', is: 0 }],
		['leadsRoom2', { seat: 3 }, { probe: 'rooms.table', at: 'leaders.1', is: '@3' }],
		['sideWins', { team: 'a' }, { probe: 'rooms.table', at: 'winner', is: 'a' }]
	];
	const TRICK: Case<TrickFormId>[] = [
		['plays', { plays: ['clubs-2', 'clubs-14'] }, { plays: ['clubs-2', 'clubs-14'] }],
		['usesPower', { seat: 1, suit: 'clubs' }, { usesPower: { seat: 1, suit: 'clubs' } }],
		[
			'trades',
			{ card: 'clubs-2', wanted: 'clubs-9' },
			{ trades: { card: 'clubs-2', wanted: 'clubs-9' } }
		],
		['takes', { seat: 2 }, { probe: 'trick.table', at: 'taker', is: '@2' }],
		[
			'mayPlay',
			{ seat: 0, card: 'hearts-9', can: false },
			{ probe: 'trick.seat', seat: 0, at: 'may', includes: 'hearts-9', not: true }
		],
		['isNow', { phase: 'pass' }, { probe: 'trick.table', at: 'phase', is: 'pass' }]
	];
	const all = <Id extends string>(forms: FormKit, cases: Case<Id>[]) =>
		cases.map(([id, values, raw]) => [id, values, raw, forms] as const);
	it.each([
		...all(ASK_FORMS, ASK),
		...all(PLACE_FORMS, PLACE),
		...all(QUICK_FORMS, QUICK),
		...all(BLUFF_FORMS, BLUFF),
		...all(TRICK_FORMS, TRICK),
		...all(ROOMS_FORMS, ROOMS)
	])('%s %o', (id, values, raw, forms) => {
		expect(entryForm(id, forms).write(values)).toEqual(raw);
		expect(formOf(raw, forms)).toEqual({ id, values });
	});

	it('gives a new player a vote where most have one, and takes it away with them', () => {
		const everyone = { cast: ['answerer', 'a', 'b'], steps: [{ votes: [1, 2, 1] }] };
		const four = withPlayer(everyone, 'b', ASK_FORMS);
		expect(four.steps).toEqual([{ votes: [1, 2, 1, 0] }]);
		expect(withoutPlayer(four, 3, ASK_FORMS)).toEqual(everyone);
		const one = { cast: ['a', 'b', 'c'], steps: [{ votes: [null, 0, null] }] };
		expect(withPlayer(one, 'a', ASK_FORMS).steps).toEqual([{ votes: [null, 0, null, null] }]);
		const said = { cast: ['a', 'b', 'c'], steps: [{ votes: [true, null, null] }] };
		expect(withPlayer(said, 'a', PLACE_FORMS).steps).toEqual([
			{ votes: [true, null, null, false] }
		]);
	});
});

describe('where a step or check is', () => {
	const parts = (
		tests: Record<string, unknown>,
		kit: Parameters<typeof parseItemTests>[1],
		partOf: (entry: never) => string | undefined
	) => {
		const found = new Map<string, string | undefined>();
		for (const file of Object.values(tests)) {
			for (const test of parseItemTests(file, kit).file!.tests) {
				for (const entry of test.steps)
					found.set(JSON.stringify(rawEntry(entry)), partOf(entry as never));
			}
		}
		return new Set(found.values());
	};

	it('is a screen of the round, or how it is won, for every kind', () => {
		expect(parts(ASK_TESTS, ASK_KIT, askPartOf)).toEqual(
			new Set(['cards', 'questions', 'found', 'missed', 'alignments', undefined])
		);
		expect(parts(PLACE_TESTS, PLACE_KIT, placePartOf)).toEqual(
			new Set(['cards', 'questions', 'accuse', 'points', undefined])
		);
		expect(parts(QUICK_TESTS, QUICK_KIT, quickPartOf)).toEqual(
			new Set(['turn', 'review', undefined])
		);
		expect(parts(BLUFF_TESTS, BLUFF_KIT, bluffPartOf)).toEqual(
			new Set(['answers', 'guess', 'points', undefined])
		);
		expect(parts(ROOMS_TESTS, ROOMS_KIT, roomsPartOf)).toEqual(
			new Set(['types', 'round', 'end', undefined])
		);
		expect(parts(TRICK_TESTS, TRICK_KIT, trickPartOf)).toEqual(new Set(['deal', 'play', 'points']));
	});
});
