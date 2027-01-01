import { describe, expect, it } from 'vitest';
import { checkSecretChoice } from '#lib/core/data/ruleset/read-secret-choices.ts';
import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
import { changedChoice, newChoice, withoutOption } from './choice-edit.ts';

const problems = (choice: SecretChoiceRule) => {
	const found: string[] = [];
	checkSecretChoice(choice, (key) => found.push(key));
	return found;
};

describe('secret choices in the Game designer', () => {
	it('adds the ready ones first, each with nothing wrong in it, then a list to name', () => {
		const choices: SecretChoiceRule[] = [];
		for (let n = 0; n < 6; n++) choices.push(newChoice(choices));
		expect(choices.map((c) => c.id)).toEqual([
			...['rock-paper-scissors', 'number', 'yes-no', 'player'],
			...['choice-1', 'choice-2']
		]);
		for (const ready of choices.slice(0, 4)) expect(problems(ready)).toEqual([]);
		expect(problems(choices[4])).toEqual(['options[0].name', 'options[1].name']);
	});

	it('keeps only what goes with what is chosen', () => {
		const rps = newChoice([]);
		const number = changedChoice(rps, { from: 'number' });
		expect(number).toMatchObject({ from: 'number', most: 10, wins: 'highest' });
		expect(number.options).toBeUndefined();
		expect(problems(number)).toEqual([]);
		const player = changedChoice(number, { from: 'player' });
		expect(player.most).toBeUndefined();
		expect(problems(player)).toEqual([]);
	});

	it('takes a thing away from the list and from what beat it', () => {
		const rps = newChoice([]);
		const left = withoutOption(rps.options!, 2);
		expect(left.map((o) => [o.id, o.beats])).toEqual([
			['rock', undefined],
			['paper', ['rock']]
		]);
		expect(problems({ ...rps, options: left })).toEqual([]);
	});
});
