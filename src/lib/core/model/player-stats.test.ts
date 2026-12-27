import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { readGame } from '#lib/core/data/ruleset/read.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { ownStats, seatStats, statOf } from './player-stats.ts';
import { castWith, run, testScript, warned } from './fixtures.test-support.ts';
import { publicProjection } from '#lib/core/sync/public-projection.ts';
import type { Command } from '#lib/core/engine/commands.ts';

// Trevor, 2026-12-24: "enable players to have stat values like money, lives, mana, etc." and
// "Sometimes this info will be public, other times it would not be".
const LIVES = {
	id: 'lives',
	name: 'Lives',
	icon: '❤️',
	start: 3,
	most: 5,
	seen: 'everyone',
	atZero: 'die'
} as const;
const MONEY = {
	id: 'money',
	name: 'Money',
	icon: '🪙',
	start: 5,
	most: 20,
	eachDay: 2,
	seen: 'player',
	atZero: 'nothing'
} as const;
const MANA = {
	id: 'mana',
	name: 'Mana',
	icon: '🔮',
	start: 0,
	most: 1,
	eachNight: 1,
	seen: 'host',
	atZero: 'nothing'
} as const;

const dealt = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'outlaw'];

function statGame(playerStats: Ruleset['playerStats'] = [LIVES, MONEY, MANA]) {
	const game: Ruleset = { ...MAIN_GAME, playerStats };
	const script = {
		...testScript,
		meta: { ...testScript.meta, id: '_meta' as const, name: 'S', game }
	};
	const cast = castWith({ script })(dealt);
	const [a, b] = cast.session.game.seating;
	const set = (seatId: string, stat: string, value: number): Command => ({
		type: 'SetStats',
		changes: [{ seatId, stat, value }]
	});
	return { ...cast, a, b, set };
}
const values = (session: ReturnType<typeof statGame>['session'], seatId: string) =>
	seatStats(session.game, session.game.seats[seatId]).map((s) => s.value);

describe('player stats', () => {
	it('start everyone on the same, a late player too', () => {
		const { session, ctx, a } = statGame();
		expect(values(session, a)).toEqual([3, 5, 0]);
		const later = run(session, ctx, { type: 'AddSeat', playerName: 'Late' });
		expect(values(later, later.game.seating.at(-1)!)).toEqual([3, 5, 0]);
	});

	it('change for one player or many as one step, within their limits', () => {
		const { session, ctx, a, b, set } = statGame();
		const next = run(session, ctx, {
			type: 'SetStats',
			changes: [
				{ seatId: a, stat: 'money', value: 99 },
				{ seatId: b, stat: 'lives', value: 1 }
			]
		});
		expect(values(next, a)).toEqual([3, 20, 0]);
		expect(values(next, b)).toEqual([1, 5, 0]);
		expect(next.log.entries.length).toBe(session.log.entries.length + 1);
		expect(warned(next, ctx, set(b, 'lives', 1))).toEqual(['no-change']);
		expect(() => run(next, ctx, set(b, 'luck', 1))).toThrow();
		expect(() => run(next, ctx, set(b, 'lives', 1.5))).toThrow();
	});

	it('kill a player who runs out of one that does, and never bring them back', () => {
		const { session, ctx, a, set } = statGame();
		const broke = run(session, ctx, set(a, 'money', 0));
		expect(broke.game.seats[a].dead).toBe(false);
		const dead = run(broke, ctx, set(a, 'lives', 0));
		expect(dead.game.seats[a].dead).toBe(true);
		expect(run(dead, ctx, set(a, 'lives', 2)).game.seats[a].dead).toBe(true);
	});

	it('go up for the living as a day and a night start, up to the most', () => {
		const { session, ctx, a, b, set } = statGame();
		const dead = run(session, ctx, set(b, 'lives', 0));
		const day = run(dead, ctx, { type: 'NewDay' });
		expect(values(day, a)).toEqual([3, 7, 0]);
		expect(values(day, b)).toEqual([0, 5, 0]);
		const night = run(day, ctx, { type: 'Dusk' });
		expect(values(night, a)).toEqual([3, 7, 1]);
		const again = run(run(night, ctx, { type: 'NewDay' }), ctx, { type: 'Dusk' });
		expect(values(again, a)).toEqual([3, 9, 1]);
	});

	it('are told only to those who may see them', () => {
		const { session, ctx, a, b, set } = statGame();
		const { game } = run(session, ctx, set(a, 'money', 17));
		const table = publicProjection(game);
		expect(table.seats[0].stats).toEqual({ lives: 3 });
		expect(JSON.stringify(table)).not.toMatch(/money|mana|17/);
		expect(ownStats(game)?.[a]).toEqual({ money: 17 });
		expect(ownStats(game)?.[b]).toEqual({ money: 5 });
		expect(JSON.stringify(ownStats(game))).not.toMatch(/mana/);
	});

	it('add nothing to a game that keeps none', () => {
		const { session } = statGame([]);
		expect(ownStats(session.game)).toBeUndefined();
		expect(publicProjection(session.game).seats[0]).not.toHaveProperty('stats');
	});

	it('stay within limits the game’s file has lowered since', () => {
		expect(statOf({ stats: { lives: 5 } }, { ...LIVES, most: 4 })).toBe(4);
	});
});

describe('reading them from a game’s file', () => {
	const problems = (playerStats: unknown[]) => {
		const read = readGame({ ...MAIN_GAME, playerStats });
		return 'issues' in read ? JSON.stringify(read.issues) : '';
	};
	it('takes good ones and names what is wrong with others', () => {
		expect(problems([LIVES, MONEY, MANA])).toBe('');
		expect(problems([LIVES, LIVES])).toMatch(/share an id/);
		expect(problems([{ ...LIVES, start: 6 }])).toMatch(/more than most/);
		expect(problems([{ ...LIVES, most: 0, start: 0 }])).toMatch(/1 to 99/);
		expect(problems([{ ...LIVES, name: ' ' }])).toMatch(/missing/);
		expect(problems(['a', 'b', 'c', 'd', 'e'].map((id) => ({ ...LIVES, id })))).toMatch(
			/no more than 4/
		);
	});
});
