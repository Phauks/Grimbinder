import { describe, expect, it } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { GuessResult } from '#lib/core/sync/room-guesses.ts';
import { guessCounts, guessQuestion, scoreGuesses } from './spectator-guesses.ts';

const game = (id: string) => ALL_RULESETS.find((r) => r.id === id)!;
const [A, B, C, D] = ['a', 'b', 'c', 'd'] as SeatId[];

describe('what spectators guess', () => {
	it('is as many as the table deals to the team that hides', () => {
		expect(guessQuestion(BOTC, 7)).toEqual({ team: 'evil', most: 2, lead: 'demon' });
		expect(guessQuestion(BOTC, 12)).toEqual({ team: 'evil', most: 3, lead: 'demon' });
	});

	it('names no leader where the whole team is alike', () => {
		for (const id of ['werewolf', 'mafia']) {
			const question = guessQuestion(game(id), 9);
			expect(question?.team, id).toBe('evil');
			expect(question?.most, id).toBeGreaterThan(0);
			expect(question?.lead, id).toBeUndefined();
		}
	});

	it('is not asked in a game with no night killer', () => {
		expect(
			guessQuestion({ ...BOTC, types: BOTC.types.filter((t) => !t.nightKill) }, 7)
		).toBeUndefined();
	});
});

describe('how well they guessed', () => {
	const guess = (name: string, picks: SeatId[], number: number, lead?: SeatId): GuessResult => ({
		name,
		picks,
		since: { kind: 'day', number },
		...(lead ? { lead } : {})
	});

	it('puts the most right first, then the Demon named, then who knew it soonest', () => {
		const ranked = scoreGuesses(
			[
				guess('one', [A, C], 1),
				guess('late', [A, B], 3, B),
				guess('wrong demon', [A, B], 1, A),
				guess('early', [A, B], 2, B),
				guess('careful', [A], 4)
			],
			{ team: [A, B], lead: [B] }
		);
		expect(ranked.map((g) => [g.name, g.right, g.found])).toEqual([
			['early', 2, true],
			['late', 2, true],
			['wrong demon', 2, false],
			['careful', 1, false],
			['one', 1, false]
		]);
	});

	it('counts who was picked, the most picked first', () => {
		expect(guessCounts([guess('x', [A, B], 1), guess('y', [D, B], 1)])).toEqual([
			{ seatId: B, count: 2 },
			{ seatId: A, count: 1 },
			{ seatId: D, count: 1 }
		]);
	});
});
