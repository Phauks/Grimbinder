import { describe, expect, test } from 'vitest';
import { MAIN_GAME } from './main-game.ts';
import {
	dayName,
	hasNights,
	nightName,
	nightOrderHeading,
	phaseName,
	phaseTitle,
	startsWithDay
} from './round-names.ts';
import type { Ruleset } from './types.ts';

type Phase = Ruleset['rounds']['phases'][number];
const withRounds = (
	night: Partial<Phase>,
	day: Partial<Phase> = {},
	nightOrder = MAIN_GAME.rounds.nightOrder
): Ruleset => ({
	...MAIN_GAME,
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
		expect([nightName(MAIN_GAME, 1), dayName(MAIN_GAME, 1), nightName(MAIN_GAME, 2)]).toEqual([
			'Night 1',
			'Day 1',
			'Night 2'
		]);
		expect([nightOrderHeading(MAIN_GAME, 'first'), nightOrderHeading(MAIN_GAME, 'other')]).toEqual([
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

	// Trevor, 2026-12-22, "Only the tabs the game has": Round and History, no Night.
	test('a game of rounds with no night opens with its round and names its tab by it', () => {
		const rounds = {
			...MAIN_GAME.rounds,
			phases: [{ runs: 'day' as const, name: 'Round {number}' }]
		};
		const game = { ...MAIN_GAME, rounds };
		expect([hasNights(game), startsWithDay(game)]).toEqual([false, true]);
		expect([phaseTitle(game, 'day'), dayName(game, 2)]).toEqual(['Round', 'Round 2']);
		expect([
			hasNights(MAIN_GAME),
			phaseTitle(MAIN_GAME, 'night'),
			phaseTitle(MAIN_GAME, 'day')
		]).toEqual([true, 'Night', 'Day']);
	});
});
