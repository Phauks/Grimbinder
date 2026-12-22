import { describe, expect, it } from 'vitest';
import { newGame, refused, run, warned } from '#lib/core/model/fixtures.test-support.ts';
import type { Command } from './commands.ts';
import { dawnGames } from './dawns.ts';
import { recentDeaths } from './recent-deaths.ts';
import { undo } from './index.ts';

// Trevor, 2026-12-22, "A: Drop-down on Day and Night": to any day or night, forward or back,
// "keeping deaths and reminders as they are".
const go = (days: number): Command => ({ type: 'GoToDay', days, phase: 'day' });
const dead = (seatId: string): Command => ({ type: 'SetDead', seatId, dead: true, cause: 'demon' });

describe('GoToDay', () => {
	it('goes forward several days, with the players as they are', () => {
		const { session, ctx, seats } = newGame(7);
		const s = run(session, ctx, dead(seats[0]));
		const later = run(s, ctx, go(3));
		expect(later.game.pastDays).toHaveLength(3);
		expect(later.game.seats).toEqual(s.game.seats);
		// One step to undo, however many days it began.
		expect(undo(later).game.pastDays).toEqual([]);
	});

	it('goes back with the players as they are, that day’s log today’s again', () => {
		const { session, ctx, seats } = newGame(7);
		const day1 = run(
			session,
			ctx,
			{ type: 'NewDay' },
			{ type: 'Nominate', nominator: seats[3], nominee: seats[1] }
		);
		const s = run(day1, ctx, { type: 'NewDay' }, dead(seats[0]), { type: 'NewDay' });
		const back = run(s, ctx, go(1));
		expect(back.game.pastDays).toHaveLength(1);
		expect(back.game.today).toEqual(day1.game.today);
		expect(back.game.seats[seats[0]].dead).toBe(true);
		expect(undo(back).game).toEqual(s.game);
		// Going on from there begins Day 2 again.
		expect(run(back, ctx, { type: 'NewDay' }).game.pastDays).toHaveLength(2);
	});

	it('changes nothing for the day it is, and refuses what is no number of days', () => {
		const { session, ctx } = newGame(5);
		expect(warned(session, ctx, go(0))).toEqual(['no-change']);
		expect(refused(session, ctx, go(-1))).toBe('invalid-day');
		expect(refused(session, ctx, go(1.5))).toBe('invalid-day');
	});

	it('leaves what is read from the last dawn right after going back', () => {
		const { session, ctx, seats } = newGame(7);
		const s = run(
			session,
			ctx,
			dead(seats[0]),
			{ type: 'NewDay' },
			dead(seats[1]),
			{ type: 'NewDay' },
			go(1)
		);
		expect(dawnGames(s.log)).toHaveLength(1);
		// Day 1's announcement is Night 1's death.
		expect(recentDeaths(s.log, s.game).map((d) => d.seatId)).toEqual([seats[0]]);
	});
});
