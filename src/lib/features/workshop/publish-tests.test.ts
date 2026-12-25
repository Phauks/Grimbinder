/** Publish runs a game's own tests on the file it is about to send (M100), whichever way it plays. */
import { describe, expect, it } from 'vitest';
import sunupTests from '#lib/core/testing/games/before-sunup.tests.json' with { type: 'json' };
import leadingTests from '#lib/core/testing/games/leading-question.tests.json' with { type: 'json' };
import { askFileValue } from '#lib/core/modes/ask-file.test-support.ts';
import tests from '#lib/core/testing/games/dry-county.tests.json' with { type: 'json' };
import { electionFileValue } from '#lib/core/modes/election-file.test-support.ts';
import { nightFileValue } from '#lib/core/modes/night-file.test-support.ts';
import crossedWiresTests from '#lib/core/testing/games/crossed-wires.tests.json' with { type: 'json' };
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { testsToPublish } from './publish-tests.ts';

describe('the tests a game of elections is published with', () => {
	it('run on the file being published, and count the ones that pass', async () => {
		const file = electionFileValue();
		const total = tests.tests.length;
		expect(await testsToPublish(file, tests)).toEqual({
			state: 'sent',
			tests,
			passing: total,
			total
		});
		const changed = {
			...file,
			game: { ...file.game, election: { ...file.game.election, failLimit: 4 } }
		};
		expect(await testsToPublish(changed, tests)).toMatchObject({ passing: total - 1, total });
	});

	it('are left out, saying why, when they can’t be read', async () => {
		const bad = { script: 'tb', tests: [{ name: 'x', steps: [{ dies: 0 }] }] };
		expect(await testsToPublish(electionFileValue(), bad)).toEqual({
			state: 'left-out',
			problem: 'script: this game plays without a script'
		});
		expect(await testsToPublish(electionFileValue(), undefined)).toEqual({ state: 'none' });
	});
});

describe('the tests a one night game is published with', () => {
	it('run on the file being published, and count the ones that pass', async () => {
		const file = nightFileValue('cards');
		const total = sunupTests.tests.length;
		const sent = { state: 'sent', tests: sunupTests, passing: total, total };
		expect(await testsToPublish(file, sunupTests)).toEqual(sent);
		const changed = { ...file, game: { ...file.game, vote: { least: 1 } } };
		expect(await testsToPublish(changed, sunupTests)).toMatchObject({
			passing: total - 2,
			total
		});
	});

	it('are left out when they are written for another kind of game', async () => {
		expect(await testsToPublish(nightFileValue('dice'), tests)).toMatchObject({
			state: 'left-out'
		});
	});
});

describe('the tests a secret word game is published with', () => {
	it('run on the file being published, and count the ones that pass', async () => {
		const file = wordFileValue('crossed-wires');
		const total = crossedWiresTests.tests.length;
		const sent = { state: 'sent', tests: crossedWiresTests, passing: total, total };
		expect(await testsToPublish(file, crossedWiresTests)).toEqual(sent);
		const types = file.game.types.map((type) => ({ ...type, notFirst: undefined }));
		const changed = { ...file, game: { ...file.game, types } };
		expect(await testsToPublish(changed, crossedWiresTests)).toMatchObject({
			passing: total - 1,
			total
		});
	});
});

describe('the tests a secret word game of questions is published with', () => {
	it('run on the file being published, and count the ones that pass', async () => {
		const file = askFileValue();
		const total = leadingTests.tests.length;
		const sent = { state: 'sent', tests: leadingTests, passing: total, total };
		expect(await testsToPublish(file, leadingTests)).toEqual(sent);
		// Five at the least: the first test deals a table of 4.
		const changed = { ...file, game: { ...file.game, setup: { ...file.game.setup, min: 5 } } };
		expect(await testsToPublish(changed, leadingTests)).toMatchObject({
			passing: total - 1,
			total
		});
	});
});
