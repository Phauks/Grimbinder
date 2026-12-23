/**
 * How many of each character type a table is dealt, worked out from the game's setup: a rule
 * for each type (`parts/setup.ts`), such as "always 1", "1, then 1 more at 10 players and every
 * 3 after" or "everyone else". Each number is a span, the least and the most, since the host may
 * pick within a range. The Game designer draws games that aren't finished, so anything a rule
 * leaves out counts as 0 here; the checker (`read.ts`) says what is missing.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import type { COUNT_RULE, SETUP_CHOICE } from './parts/setup.ts';

export type CountRule = SpecValue<typeof COUNT_RULE>;
export type CountRules = Readonly<Record<string, CountRule>>;
export type DealSetup = SpecValue<typeof SETUP_CHOICE>;

/** The fewest and the most of something: the same number twice unless the host picks. */
export interface Span {
	least: number;
	most: number;
}

/** As many players as a game may say it takes; no table is near it, and every count is listed. */
export const MOST_PLAYERS = 100;

const NONE: Span = { least: 0, most: 0 };
const whole = (n: unknown): number => (typeof n === 'number' && n > 0 ? Math.floor(n) : 0);
const exactly = (n: unknown): Span => ({ least: whole(n), most: whole(n) });

/** What one rule deals `players` players; 0 for everyone else, which depends on the others. */
export function ruleSpan(rule: CountRule | undefined, players: number): Span {
	switch (rule?.kind) {
		case 'same':
			return exactly(rule.count);
		case 'steps': {
			const every = whole(rule.every);
			const past = players - whole(rule.from);
			const ups = past < 0 ? 0 : 1 + (every ? Math.floor(past / every) : 0);
			const count = whole(rule.start) + ups;
			return exactly(rule.most === undefined ? count : Math.min(count, rule.most));
		}
		case 'share':
			return exactly(whole(rule.per) ? players / whole(rule.per) : 0);
		case 'range':
			return { least: whole(rule.min), most: Math.max(whole(rule.min), whole(rule.max)) };
		case 'each':
			return exactly(rule.counts?.[players]);
		default:
			return NONE;
	}
}

/** The type everyone else is dealt; none in a game whose rules count every seat. */
export const restType = (rules: CountRules | undefined): string | undefined =>
	Object.keys(rules ?? {}).find((type) => rules![type]?.kind === 'rest');

/** What the rules deal `players` players before anyone is everyone else. */
export function countedSpan(rules: CountRules, players: number): Span {
	return Object.values(rules).reduce<Span>((sum, rule) => {
		const { least, most } = ruleSpan(rule, players);
		return { least: sum.least + least, most: sum.most + most };
	}, NONE);
}

/**
 * How many of each type `players` players are dealt, by type; undefined past the game's fewest
 * and most players, and in a game with no rules, where the host picks every count.
 */
export function spansAt(
	{ min, max, counts }: DealSetup,
	players: number
): Readonly<Record<string, Span>> | undefined {
	if (!counts || players < min || players > max) return undefined;
	const counted = countedSpan(counts, players);
	const seats = (n: number) => Math.min(players, Math.max(0, n));
	return Object.fromEntries(
		Object.entries(counts).map(([type, rule]) => {
			const { least, most } =
				rule?.kind === 'rest'
					? { least: players - counted.most, most: players - counted.least }
					: ruleSpan(rule, players);
			return [type, { least: seats(least), most: seats(most) }];
		})
	);
}

/**
 * One table of `players` players, by type: the fewest of each type the host picks, with
 * everyone else filling the rest. Undefined where `spansAt` is.
 */
export function rowAt(
	setup: DealSetup,
	players: number
): Readonly<Record<string, number>> | undefined {
	const spans = spansAt(setup, players);
	const rest = restType(setup.counts);
	return (
		spans &&
		Object.fromEntries(
			Object.entries(spans).map(([type, { least, most }]) => [type, type === rest ? most : least])
		)
	);
}

/**
 * The first number of players the rules can't deal each one character, and how many they would
 * deal; undefined when they deal every table. A pick within a range takes what seats are left.
 */
export function misdealt(setup: DealSetup): { players: number; dealt: number } | undefined {
	const { counts } = setup;
	if (!counts) return undefined;
	const rest = restType(counts) !== undefined;
	for (const players of playerCounts(setup)) {
		const { least, most } = countedSpan(counts, players);
		if (least > players) return { players, dealt: least };
		if (!rest && most < players) return { players, dealt: most };
	}
	return undefined;
}

/** Every number of players the game takes, fewest first. */
export function playerCounts({ min, max }: Pick<DealSetup, 'min' | 'max'>): number[] {
	const least = Math.max(0, whole(min));
	const most = Math.min(whole(max), least + MOST_PLAYERS);
	return Array.from({ length: Math.max(0, most - least + 1) }, (_, i) => least + i);
}

/**
 * The least and the most of a type over every number of players the game takes ("1 to 3 Minions
 * at 5 to 15 players"); undefined when the host picks every count.
 */
export function typeSpan(setup: DealSetup, type: string): Span | undefined {
	if (!setup.counts) return undefined;
	const spans = playerCounts(setup).map((players) => spansAt(setup, players)?.[type] ?? NONE);
	if (!spans.length) return NONE;
	return {
		least: Math.min(...spans.map((s) => s.least)),
		most: Math.max(...spans.map((s) => s.most))
	};
}

/** Every number in a span, fewest first. */
export const spanValues = ({ least, most }: Span): number[] =>
	Array.from({ length: Math.max(0, most - least) + 1 }, (_, i) => least + i);

// Rules from numbers.

/** The number of a type a table is dealt, by player count. */
type Numbers = Readonly<Record<string, number>>;

/** The plainest rule that deals exactly `numbers` from `min` to `max` players. */
export function ruleFrom(numbers: Numbers, min: number, max: number): CountRule {
	const players = playerCounts({ min, max });
	const deals = (rule: CountRule) => players.every((n) => ruleSpan(rule, n).least === numbers[n]);
	const each: CountRule = { kind: 'each', counts: numbers };
	const start = numbers[min];
	if (start === undefined) return each;
	const from = players.find((n) => numbers[n] !== start);
	if (from === undefined) return { kind: 'same', count: start };
	const next = players.find((n) => n > from && numbers[n] !== numbers[from]);
	const every = next === undefined ? {} : { every: next - from };
	const steps: CountRule = { kind: 'steps', start, from, ...every };
	const most = numbers[max];
	const ways: CountRule[] = [steps, ...(most ? [{ ...steps, most } as CountRule] : [])];
	return ways.find(deals) ?? each;
}

/** How many of each type a table is dealt, by player count. */
export type CountTable = Readonly<Record<string, Numbers>>;

/**
 * A table of counts as rules, the way games were written before rules (`kept-files.ts`): the
 * commonest type is everyone else when every row deals each player one character, and each other
 * type gets the plainest rule that deals its column.
 */
export function rulesFromTable(table: CountTable, min: number, max: number): CountRules {
	const players = playerCounts({ min, max });
	const row = (n: number): Numbers => table[n] ?? {};
	const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);
	const types = [...new Set(Object.values(table).flatMap((r) => Object.keys(r)))];
	const total = (type: string) => sum(players.map((n) => row(n)[type] ?? 0));
	const full = players.length > 0 && players.every((n) => sum(Object.values(row(n))) === n);
	const rest = full ? types.reduce((a, b) => (total(b) > total(a) ? b : a)) : undefined;
	return Object.fromEntries(
		types
			// A type that is never dealt needs no rule.
			.filter((type) => !full || total(type) > 0)
			.map((type) => {
				if (type === rest) return [type, { kind: 'rest' }];
				// A row the table lacks stays missing, for the checker to name.
				const numbers = Object.fromEntries(
					players.filter((n) => table[n]).map((n) => [n, row(n)[type] ?? 0])
				);
				return [type, ruleFrom(numbers, min, max)];
			})
	);
}
