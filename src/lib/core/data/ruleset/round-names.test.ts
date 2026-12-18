import { describe, expect, test } from 'vitest';
import { BOTC } from './botc.ts';
import { dayName, nightName, nightOrderHeading, phaseName } from './round-names.ts';
import type { Ruleset } from './types.ts';

type Phase = Ruleset['rounds']['phases'][number];
const withRounds = (
	night: Partial<Phase>,
	day: Partial<Phase> = {},
	nightOrder = BOTC.rounds.nightOrder
): Ruleset => ({
	...BOTC,
	rounds: {
		phases: [
			{ runs: 'night', name: 'Night {number}', ...night },
			{ runs: 'day', name: 'Day {number}', ...day }
		],
		nightOrder
	}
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
		const game = withRounds({ firstNumber: 0 });
		expect([nightName(game, 1), dayName(game, 1), nightName(game, 2)]).toEqual([
			'Night 0',
			'Day 1',
			'Night 1'
		]);
	});

	test('the first night can have its own name, and every night and day its own word', () => {
		const game = withRounds(
			{ first: 'Prologue', name: 'Dusk {number}' },
			{ name: 'Morning {number}' },
			{ first: 'Prologue', other: 'Each dusk' }
		);
		expect([nightName(game, 1), dayName(game, 1), nightName(game, 2)]).toEqual([
			'Prologue',
			'Morning 1',
			'Dusk 2'
		]);
		expect(nightOrderHeading(game, 'other')).toBe('Each dusk');
	});

	test('a game names its phases in its own words, whatever they run as', () => {
		const game = withRounds({ name: 'Mission {number}' }, { name: 'Council {number}' });
		expect([phaseName(game, 'night', 2), phaseName(game, 'day', 2)]).toEqual([
			'Mission 2',
			'Council 2'
		]);
	});
});
