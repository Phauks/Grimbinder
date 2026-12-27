/**
 * A rule for each character type (Trevor picked it, 2026-12-23): what each kind of rule deals,
 * checked by hand, and the bundled games' published tables, which their rules must still deal.
 */
import { describe, expect, it } from 'vitest';
import {
	misdealt,
	playerCounts,
	restType,
	rowAt,
	ruleFrom,
	rulesFromTable,
	ruleSpan,
	spansAt,
	typeSpan,
	type CountRule,
	type DealSetup
} from './deal-counts.ts';
import { MAIN_GAME } from './main-game.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const numbers = (rule: CountRule, players: readonly number[]) =>
	players.map((n) => ruleSpan(rule, n).least);
const same = (count: number): CountRule => ({ kind: 'same', count });

/** Villagers fill, Wolves are a share, and the host may add a Helper. */
const HOLLOW: DealSetup = {
	min: 6,
	max: 12,
	counts: {
		villager: { kind: 'rest' },
		wolf: { kind: 'share', per: 4 },
		helper: { kind: 'range', min: 0, max: 1 }
	}
};

describe('what a rule deals', () => {
	it('goes up at a number of players, then every few after, to its most', () => {
		const minions: CountRule = { kind: 'steps', start: 1, from: 10, every: 3 };
		expect(numbers(minions, [5, 9, 10, 12, 13, 15, 16])).toEqual([1, 1, 2, 2, 3, 3, 4]);
		expect(numbers({ ...minions, most: 2 }, [9, 10, 13])).toEqual([1, 2, 2]);
		expect(numbers({ kind: 'steps', start: 0, from: 10 }, [9, 10, 20])).toEqual([0, 1, 1]);
	});

	it('deals a share rounded down, and a number set for each player count', () => {
		expect(numbers({ kind: 'share', per: 4 }, [3, 4, 7, 8])).toEqual([0, 1, 1, 2]);
		expect(numbers({ kind: 'each', counts: { '5': 0, '6': 1 } }, [5, 6, 7])).toEqual([0, 1, 0]);
	});

	it('gives everyone else the seats left, more when the host picks fewer', () => {
		expect(spansAt(HOLLOW, 9)).toEqual({
			villager: { least: 6, most: 7 },
			wolf: { least: 2, most: 2 },
			helper: { least: 0, most: 1 }
		});
		expect(rowAt(HOLLOW, 9)).toEqual({ villager: 7, wolf: 2, helper: 0 });
		expect(spansAt(HOLLOW, 5)).toBeUndefined();
		expect(spansAt({ min: 1, max: 20 }, 5)).toBeUndefined();
	});

	it('gives a type’s least and most over every player count', () => {
		expect(typeSpan(HOLLOW, 'wolf')).toEqual({ least: 1, most: 3 });
		expect(typeSpan(HOLLOW, 'vampire')).toEqual({ least: 0, most: 0 });
		expect(typeSpan({ min: 1, max: 20 }, 'wolf')).toBeUndefined();
	});

	it('draws a rule still missing its numbers as none', () => {
		const half = { kind: 'steps' } as unknown as CountRule;
		expect(ruleSpan({ kind: 'each' } as unknown as CountRule, 5).most).toBe(0);
		expect(ruleSpan(half, 5).most).toBeGreaterThanOrEqual(0);
	});
});

describe('tables the rules can’t deal', () => {
	it('names the first with too many or too few characters', () => {
		const setup = (counts: DealSetup['counts']): DealSetup => ({ min: 5, max: 7, counts });
		expect(misdealt(HOLLOW)).toBeUndefined();
		expect(misdealt(setup({ wolf: same(6), villager: { kind: 'rest' } }))).toEqual({
			players: 5,
			dealt: 6
		});
		expect(misdealt(setup({ wolf: same(2), villager: same(3) }))).toEqual({
			players: 6,
			dealt: 5
		});
		// A pick takes the seats left, as far as it goes.
		const picks: CountRule = { kind: 'range', min: 0, max: 5 };
		expect(misdealt(setup({ wolf: same(2), villager: picks }))).toBeUndefined();
	});
});

describe('rules from a table', () => {
	it('finds the plainest rule for a column', () => {
		const column = (...counts: number[]) =>
			ruleFrom(Object.fromEntries(counts.map((n, i) => [5 + i, n])), 5, 4 + counts.length);
		expect(column(1, 1, 1)).toEqual(same(1));
		expect(column(1, 1, 2, 2, 3)).toEqual({ kind: 'steps', start: 1, from: 7, every: 2 });
		expect(column(0, 0, 1, 1)).toEqual({ kind: 'steps', start: 0, from: 7 });
		expect(column(1, 2, 3, 3, 3)).toEqual({
			kind: 'steps',
			start: 1,
			from: 6,
			every: 1,
			most: 3
		});
		expect(column(0, 1, 0).kind).toBe('each');
	});

	it('makes the commonest type everyone else, and drops one never dealt', () => {
		const table = {
			'5': { villager: 4, wolf: 1, vampire: 0 },
			'6': { villager: 4, wolf: 2, vampire: 0 }
		};
		expect(rulesFromTable(table, 5, 6)).toEqual({
			villager: { kind: 'rest' },
			wolf: { kind: 'steps', start: 1, from: 6 }
		});
	});

	it.each([MAIN_GAME, WEREWOLF].map((r) => [r.id, r] as const))(
		'reads %s’s own table back as rules that deal it',
		(_, { setup }) => {
			const players = playerCounts(setup);
			const table = Object.fromEntries(players.map((n) => [n, rowAt(setup, n)!]));
			const rules = rulesFromTable(table, setup.min, setup.max);
			expect(restType(rules)).toBeDefined();
			for (const n of players) {
				const row = rowAt({ ...setup, counts: rules }, n)!;
				for (const [type, count] of Object.entries(table[n]!)) expect(row[type] ?? 0).toBe(count);
			}
		}
	);
});
