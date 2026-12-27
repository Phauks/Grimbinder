import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { equal, matches, meets } from './compare.ts';
import { playingGame, scriptContext, testsContext } from './context.ts';
import { flowPartOf } from './flow-parts.ts';
import { parseItemTests, type ItemTest } from './format.ts';
import { runTestsFile } from './run.ts';
import { classicScript, WEREWOLF, WEREWOLF_FILE } from '#lib/core/testing/games/index.ts';

const town = ['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager', 'villager'];

function oneTest(test: unknown) {
	return parseItemTests({ script: 'classic-werewolf', tests: [test] });
}

describe('reading a tests file', () => {
	it('reads steps, checks and their arguments', () => {
		const { file, problems } = oneTest({
			name: 'a lynch',
			cast: town,
			steps: [{ dies: 3 }, { probe: 'night.steps', night: 'first', is: ['dusk'] }]
		});
		expect(problems).toEqual([]);
		expect(file?.tests[0].steps).toEqual([
			{ step: 'dies', value: 3 },
			{ probe: 'night.steps', args: { night: 'first' }, expect: 'is', value: ['dusk'] }
		]);
	});

	it('says where each problem is', () => {
		const { file, problems } = oneTest({
			name: 'broken',
			extra: 1,
			cast: town,
			steps: [
				{ die: 3 },
				{ dies: 9 },
				{ probe: 'nobody' },
				{ probe: 'night.steps', is: [] },
				{ probe: 'day.votesNeeded', is: 4, matches: 4 }
			]
		});
		expect(file).toBeUndefined();
		expect(problems).toEqual([
			'tests[0]: unknown field "extra"',
			expect.stringMatching(/^tests\[0\]\.steps\[0\]: one of the steps dies, /),
			expect.stringMatching(/^tests\[0\]\.steps\[1\]\.dies: a seat/),
			'tests[0].steps[2].probe: no probe "nobody"',
			'tests[0].steps[3]: night.steps needs "night"',
			'tests[0].steps[4]: one of is, matches, includes, contains'
		]);
	});

	it('needs a cast for a step or a game question, and a check in every test', () => {
		expect(oneTest({ name: 'x', steps: [{ dies: 0 }] }).problems).toEqual([
			'tests[0].steps[0]: a step needs a cast',
			'tests[0].steps: at least one check'
		]);
		expect(oneTest({ name: 'x', steps: [{ probe: 'game.ends', is: [] }] }).problems).toEqual([
			'tests[0].steps[0]: game.ends needs a cast'
		]);
	});

	it('refuses two tests with one name, a file with no tests, and a script that is no script', () => {
		const test = { name: 'same', steps: [{ probe: 'script.game', is: 'werewolf' }] };
		expect(parseItemTests({ script: 'x', tests: [test, test] }).problems).toEqual([
			'tests[1]: a second test named "same"'
		]);
		expect(parseItemTests({}).problems).toEqual(['tests: a list of at least one test']);
		expect(parseItemTests({ script: [], tests: [test] }).problems).toEqual([
			"script: a bundled script's id, or a list of characters: ids, or a custom character's script entry"
		]);
	});
});

describe('comparing answers', () => {
	it('is: equal, with fields in any order and undefined fields left out', () => {
		expect(equal({ a: 1, b: [2] }, { b: [2], a: 1 })).toBe(true);
		expect(equal({ a: 1, c: undefined }, { a: 1 })).toBe(true);
		expect(equal({ a: 1, b: 2 }, { a: 1 })).toBe(false);
		expect(equal([1, 2], [2, 1])).toBe(false);
	});

	it('matches: the expected fields, item by item in a list', () => {
		expect(matches({ a: 1, b: 2 }, { a: 1 })).toBe(true);
		expect(matches([{ a: 1, b: 2 }], [{ a: 1 }])).toBe(true);
		expect(matches([{ a: 1 }, { a: 2 }], [{ a: 1 }])).toBe(false);
	});

	it('includes: a list with an item that matches', () => {
		expect(meets('includes', [{ winner: 'evil' }, { winner: 'good' }], { winner: 'good' })).toBe(
			true
		);
		expect(meets('includes', [], { winner: 'good' })).toBe(false);
		expect(meets('includes', 'good', 'good')).toBe(false);
	});
});

describe('running a test', () => {
	const context = scriptContext(classicScript(WEREWOLF_FILE), testGameData());
	function run(raw: unknown) {
		const { file, problems } = oneTest(raw);
		expect(problems).toEqual([]);
		const test = file!.tests[0] as ItemTest;
		return runTestsFile({ tests: [test] }, () => context)[0].failures.map((f) => f.message);
	}

	it('passes with nothing to report', () => {
		expect(run({ name: 'x', cast: town, steps: [{ probe: 'day.votesNeeded', is: 4 }] })).toEqual(
			[]
		);
	});

	it('names the check that failed, what it expected and what it got', () => {
		expect(
			run({
				name: 'x',
				cast: town,
				steps: [{ dies: 3 }, { dies: 4 }, { probe: 'day.votesNeeded', is: 4 }]
			})
		).toEqual(['steps[2] day.votesNeeded: expected it to is 4, got 3']);
	});

	it('stops at a step the engine refuses, naming it', () => {
		expect(
			run({
				name: 'x',
				cast: town,
				steps: [{ dies: 'saloonowner' }, { probe: 'game.ends', is: [] }]
			})
		).toEqual([expect.stringMatching(/^steps\[0\] dies: /)]);
	});

	it('fails a cast it cannot seat', () => {
		expect(run({ name: 'x', cast: ['nobody'], steps: [{ probe: 'game.ends', is: [] }] })).toEqual([
			expect.stringMatching(/^the cast could not be seated|^steps\[0\]/)
		]);
	});
});

describe('running a whole tests file', () => {
	const data = testGameData();
	const empty = { meta: { name: 'Empty' }, entries: [] };
	const contextOf = (script: unknown) =>
		script === 'classic-werewolf'
			? scriptContext(classicScript(WEREWOLF_FILE), data)
			: testsContext(script as string | undefined, data, empty);

	it('says how each test went, where it failed and what a check got', () => {
		const { file } = parseItemTests({
			script: 'classic-werewolf',
			tests: [
				{ name: 'passes', cast: town, steps: [{ probe: 'day.votesNeeded', is: 4 }] },
				{
					name: 'fails',
					cast: town,
					steps: [{ dies: 3 }, { dies: 4 }, { probe: 'day.votesNeeded', is: 4 }]
				},
				{
					name: 'waits',
					waits: 'not yet',
					cast: town,
					steps: [{ probe: 'day.votesNeeded', is: 9 }]
				}
			]
		});
		const results = runTestsFile(file!, contextOf);
		expect(results.map((r) => [r.name, r.outcome])).toEqual([
			['passes', 'pass'],
			['fails', 'fail'],
			['waits', 'waits']
		]);
		expect(results[1].failures).toEqual([
			{ step: 2, message: 'steps[2] day.votesNeeded: expected it to is 4, got 3', got: 3 }
		]);
	});

	it('fails a test whose script does not load, rather than every test', () => {
		const { file } = parseItemTests({
			tests: [
				{ name: 'lost', script: 'no-such-script', steps: [{ probe: 'script.game', is: 'x' }] },
				{ name: 'fine', steps: [{ probe: 'script.problems', is: [] }] }
			]
		});
		const results = runTestsFile(file!, contextOf);
		expect(results.map((r) => r.outcome)).toEqual(['fail', 'pass']);
		expect(results[0].failures[0].message).toMatch(/no script "no-such-script"/);
	});

	it('plays the script with the game being tested as its game', () => {
		const own = { ...WEREWOLF, id: 'village-wolves', name: 'Village Wolves' };
		const context = playingGame(contextOf('classic-werewolf'), own);
		const { file } = parseItemTests({
			tests: [{ name: 'own game', steps: [{ probe: 'script.game', is: 'village-wolves' }] }]
		});
		expect(runTestsFile(file!, () => context)[0].outcome).toBe('pass');
	});
});

describe("a test's parts on the flowchart", () => {
	it('puts deaths, the day, the night and the end where the game draws them', () => {
		const { file } = parseItemTests({
			tests: [
				{
					name: 'x',
					cast: town,
					steps: [
						{ dies: 3 },
						{ execute: 1 },
						{ dusk: true },
						{ drunk: 2 },
						{ probe: 'game.ends', is: [] },
						{ probe: 'setup.counts', players: 7, is: {} },
						{ probe: 'voteWorth', seat: 1, is: 1 }
					]
				}
			]
		});
		expect(file!.tests[0].steps.map(flowPartOf)).toEqual([
			'death',
			'day',
			'night',
			undefined,
			'alignments',
			'setup',
			undefined
		]);
	});
});
