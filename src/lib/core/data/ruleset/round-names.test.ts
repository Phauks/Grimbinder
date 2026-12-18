import { describe, expect, test } from 'vitest';
import { BOTC } from './botc.ts';
import { dayName, nightName, nightOrderHeading } from './round-names.ts';
import type { Ruleset } from './types.ts';

const withRounds = (rounds: Partial<Ruleset['rounds']>): Ruleset => ({
	...BOTC,
	rounds: { ...BOTC.rounds, ...rounds }
});

describe('round names', () => {
	test('a game that leaves them out names its rounds as Blood on the Clocktower does', () => {
		expect([nightName(BOTC, 1), dayName(BOTC, 1), nightName(BOTC, 2)]).toEqual([
			'Night 1',
			'Day 1',
			'Night 2'
		]);
		expect([nightOrderHeading(BOTC, 'first'), nightOrderHeading(BOTC, 'other')]).toEqual([
			'First night',
			'Other nights'
		]);
	});

	test('a game whose first night is Night 0 shows every night one lower, and its days as they are', () => {
		const game = withRounds({ firstNightNumber: 0 });
		expect([nightName(game, 1), dayName(game, 1), nightName(game, 2)]).toEqual([
			'Night 0',
			'Day 1',
			'Night 1'
		]);
	});

	test('the first night can have its own name, and every night and day its own word', () => {
		const game = withRounds({
			firstNight: 'Prologue',
			night: 'Dusk {number}',
			day: 'Morning {number}',
			nightOrder: { first: 'Prologue', other: 'Each dusk' }
		});
		expect([nightName(game, 1), dayName(game, 1), nightName(game, 2)]).toEqual([
			'Prologue',
			'Morning 1',
			'Dusk 2'
		]);
		expect(nightOrderHeading(game, 'other')).toBe('Each dusk');
	});
});
