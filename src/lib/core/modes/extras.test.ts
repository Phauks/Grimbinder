/**
 * Hidden extras: A Script of Infinite Possibilities
 * (https://chillclocktower.com/2024/04/28/a-script-of-infinite-possibilities/).
 */
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import {
	allowedOffScript,
	announceBounds,
	announcedRange,
	extraCandidates,
	extraTotal,
	rollExtras
} from './extras.ts';
import { NO_RESTRICTIONS, runsSection } from './pool.ts';
import { withRules } from './combine.ts';
import { STANDARD } from './registry.ts';
import { specialRuleById } from '#lib/core/testing/special-rules/index.ts';

const data = committedGameData();
const tb = data.characters.filter((c) => c.edition === 'tb');
// Since 2026-10-18 a special rule, played here on Standard.
const infinite = withRules(STANDARD, [specialRuleById('infinite-possibilities')!]);

describe('rollExtras', () => {
	// Trevor, 2026-10-18: "1-4 hidden extra characters from off the script".
	it('adds 1 to 4 characters from off the script, of the mode’s row types', () => {
		expect(extraTotal(infinite)).toEqual({ min: 1, max: 4 });
		const seen = new Set<number>();
		for (let i = 0; i < 200; i++) {
			const extras = rollExtras(infinite, tb, data.characters, NO_RESTRICTIONS, Math.random);
			seen.add(extras.length);
			expect(extras.length).toBeGreaterThanOrEqual(1);
			expect(extras.length).toBeLessThanOrEqual(4);
			for (const c of extras) {
				expect(['townsfolk', 'outsider', 'minion', 'demon']).toContain(c.type);
				expect(tb.some((t) => t.id === c.id)).toBe(false);
			}
			// One of each type (Trevor, 2026-10-19).
			for (const type of ['townsfolk', 'outsider', 'minion', 'demon'])
				expect(extras.filter((c) => c.type === type).length).toBeLessThanOrEqual(1);
		}
		expect([...seen].sort()).toEqual([1, 2, 3, 4]);
	});

	it('never picks a restricted character', () => {
		const minions = extraCandidates(infinite, 'minion', tb, data.characters, NO_RESTRICTIONS);
		const banned = minions.slice(1).map((c) => c.id);
		// random() 0.99 keeps every row, so the Minion row is filled.
		const extras = rollExtras(infinite, tb, data.characters, { banned, allowed: [] }, () => 0.99);
		expect(extras.find((c) => c.type === 'minion')?.id).toBe(minions[0].id);
	});

	it('adds none for a mode without hidden extras', () => {
		expect(rollExtras(STANDARD, tb, data.characters, NO_RESTRICTIONS, Math.random)).toEqual([]);
	});
});

// Trevor (2026-10-19): with 2 hidden, "1-3, 1-4, 2-3, 2" are all true.
describe('announceBounds', () => {
	it('offers every range that holds the real number, within the mode', () => {
		expect(announceBounds(2, { min: 1, max: 4 })).toEqual({ lows: [1, 2], highs: [2, 3, 4] });
	});

	it('still holds the real number when it is outside the mode', () => {
		expect(announceBounds(0, { min: 1, max: 4 })).toEqual({ lows: [0], highs: [0, 1, 2, 3, 4] });
	});
});

describe('announcedRange', () => {
	it('is one either side, within the mode', () => {
		expect(announcedRange(2, { min: 1, max: 4 })).toEqual([1, 3]);
		expect(announcedRange(4, { min: 1, max: 4 })).toEqual([3, 4]);
		expect(announcedRange(1, { min: 1, max: 4 })).toEqual([1, 2]);
	});
});

describe('runsSection', () => {
	it('runs the hidden extras pool itself', () => {
		expect(runsSection(infinite, 'pool')).toBe(true);
	});
});

// Trevor, 2026-10-23: "Not in the script error should consider if special rule is in play".
describe('allowedOffScript', () => {
	const extras = ['goon', 'witch'];

	// +1: the chosen script plus exactly one off-script character (Trevor, 2026-10-22).
	it('lets +1’s character be off the script', () => {
		const plusOne = withRules(STANDARD, [specialRuleById('plus-one')!]);
		expect([...allowedOffScript(plusOne, ['goon'])]).toEqual(['goon']);
	});

	// https://chillclocktower.com/2024/04/28/a-script-of-infinite-possibilities/
	it('lets A Script of Infinite Possibilities’ characters be off the script', () => {
		expect([...allowedOffScript(infinite, extras)]).toEqual(extras);
	});

	it('lets none be off the script without a rule that adds them', () => {
		expect(allowedOffScript(STANDARD, extras).size).toBe(0);
		expect(allowedOffScript(withRules(STANDARD, [specialRuleById('specters')!]), extras).size).toBe(
			0
		);
	});
});
