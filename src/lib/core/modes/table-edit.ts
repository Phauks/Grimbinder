/**
 * What the edits of every kind of game the app runs itself share (`elections/edit.ts`,
 * `one-night/edit.ts`): new ids, settings taken in and out, and the rules for how many of each
 * role a table is dealt.
 */

import {
	playerCounts,
	restType,
	rowAt,
	ruleFrom,
	type CountRule,
	type CountRules,
	type DealSetup
} from '#lib/core/data/ruleset/deal-counts.ts';

/** The object without one of its settings. */
export function without<T extends object, K extends keyof T>(object: T, key: K): Omit<T, K> {
	const next = { ...object };
	delete next[key];
	return next;
}

/** The object with a setting changed, or left out when undefined. */
export const withSetting = <T extends object, K extends keyof T>(
	object: T,
	key: K,
	value: T[K] | undefined
): T => (value === undefined ? (without(object, key) as T) : { ...object, [key]: value });

/** An id for a new team, role or card, from its name, that none of `taken` has. */
export function newId(name: string, taken: readonly { readonly id: string }[]): string {
	const plain = name
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^[^a-z]+|-+$/g, '')
		.slice(0, 30);
	const base = plain || 'new';
	const used = new Set(taken.map((t) => t.id));
	let id = base;
	for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
	return id;
}

/** The nearest of `known` player counts to this one, which a new count plays like. */
export const nearestCount = (known: readonly number[], players: number): number =>
	known.reduce(
		(a, b) => (Math.abs(b - players) < Math.abs(a - players) ? b : a),
		known[0] ?? players
	);

/**
 * The setup for `min` to `max` players. A type with a number set for each player count gets the
 * nearest one's at a new count, and every other rule already says what it deals there.
 */
export function withPlayerRange<S extends DealSetup>(setup: S, min: number, max: number): S {
	const { counts } = setup;
	if (!counts) return { ...setup, min, max };
	const between = (rule: CountRule): CountRule => {
		if (rule?.kind !== 'each') return rule;
		const known = Object.keys(rule.counts).map(Number);
		return {
			...rule,
			counts: Object.fromEntries(
				playerCounts({ min, max }).map((n) => [n, rule.counts[nearestCount(known, n)] ?? 0])
			)
		};
	};
	return {
		...setup,
		min,
		max,
		counts: Object.fromEntries(Object.entries(counts).map(([type, rule]) => [type, between(rule)]))
	};
}

/**
 * The rules with one type's changed, or taken out (never dealt) when undefined. Only one type is
 * everyone else, so the one that was keeps what it dealt as a number for each player count.
 */
export function withCountRule(setup: DealSetup, type: string, rule: CountRule | undefined) {
	const counts = setup.counts ?? {};
	const rest = restType(counts);
	if (rule?.kind !== 'rest' || rest === undefined || rest === type)
		return withSetting(counts, type, rule);
	const kept = ruleFrom(countsAsSet(setup, rest), setup.min, setup.max);
	return { ...counts, [rest]: kept, [type]: rule };
}

/** How many of a type each table is dealt now, by player count. */
export const countsAsSet = (setup: DealSetup, type: string): Record<string, number> =>
	Object.fromEntries(playerCounts(setup).map((n) => [n, rowAt(setup, n)?.[type] ?? 0]));

/** The host picks how many of every type, as in a game that says nothing of its counts. */
export const hostPicks = (types: readonly string[], max: number): CountRules =>
	Object.fromEntries(types.map((type) => [type, { kind: 'range', min: 0, max }]));

/**
 * Without a type: its seats go to `heir`, when both say how many plainly, or else to everyone
 * else, whom `heir` becomes in a game that has no one left to be.
 */
export function withoutType(counts: CountRules, id: string, heir: string | undefined): CountRules {
	const gone = counts[id];
	const left: CountRules = withSetting(counts, id, undefined);
	if (!gone || heir === undefined) return left;
	const own = left[heir];
	if (gone.kind === 'rest' || !own) return { ...left, [heir]: gone };
	const more = gone.kind === 'same' ? withMore(own, gone.count) : undefined;
	if (more) return { ...left, [heir]: more };
	return restType(left) === undefined ? { ...left, [heir]: { kind: 'rest' } } : left;
}

/** The rule dealing `more` more at every table; undefined where it can't say so plainly. */
function withMore(rule: CountRule, more: number): CountRule | undefined {
	switch (rule.kind) {
		case 'same':
			return { ...rule, count: rule.count + more };
		case 'steps':
			return {
				...rule,
				start: rule.start + more,
				...(rule.most === undefined ? {} : { most: rule.most + more })
			};
		case 'each':
			return {
				...rule,
				counts: Object.fromEntries(Object.entries(rule.counts).map(([n, c]) => [n, c + more]))
			};
		default:
			return undefined;
	}
}

/** The number of players a view of the game opens on, a usual table's, or the one `chosen`. */
export const tableShown = (
	{ setup: { min, max } }: { setup: { min: number; max: number } },
	chosen?: number
): number => Math.min(max, Math.max(min, chosen ?? min + 3));
