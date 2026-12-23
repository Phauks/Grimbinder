import { describe, expect, it } from 'vitest';
import {
	misdealt,
	playerCounts,
	rowAt,
	type CountRules,
	type DealSetup
} from '#lib/core/data/ruleset/deal-counts.ts';
import { hostPicks, withCountRule, withoutType, withPlayerRange } from './table-edit.ts';

const SETUP: DealSetup = {
	min: 5,
	max: 8,
	counts: {
		villager: { kind: 'rest' },
		wolf: { kind: 'steps', start: 1, from: 7 },
		hermit: { kind: 'each', counts: { '5': 0, '6': 1, '7': 0, '8': 1 } }
	}
};
const rows = (setup: DealSetup) => playerCounts(setup).map((n) => rowAt(setup, n));

describe('how many of each type, edited', () => {
	it('keeps one type everyone else: the one that was deals what it did', () => {
		const counts = withCountRule(SETUP, 'wolf', { kind: 'rest' });
		expect(counts.wolf).toEqual({ kind: 'rest' });
		expect(counts.villager).toEqual({ kind: 'steps', start: 4, from: 7 });
		expect(rows({ ...SETUP, counts })).toEqual(rows(SETUP));
	});

	it('gives a new player count the number of the nearest', () => {
		const wider = withPlayerRange(SETUP, 4, 9);
		expect(wider.counts?.hermit).toEqual({
			kind: 'each',
			counts: { '4': 0, '5': 0, '6': 1, '7': 0, '8': 1, '9': 1 }
		});
		expect(wider.counts?.wolf).toEqual(SETUP.counts?.wolf);
		expect(misdealt(wider)).toBeUndefined();
		expect(withPlayerRange({ min: 1, max: 20 }, 2, 9)).toEqual({ min: 2, max: 9 });
	});

	it('gives a removed type’s seats to another, however each says how many', () => {
		const counts: CountRules = SETUP.counts!;
		expect(withoutType(counts, 'villager', 'wolf').wolf).toEqual({ kind: 'rest' });
		const plain: CountRules = { ...counts, demon: { kind: 'same', count: 1 } };
		expect(withoutType(plain, 'demon', 'wolf').wolf).toEqual({ kind: 'steps', start: 2, from: 7 });
		const gone = withoutType(counts, 'hermit', 'wolf');
		expect(gone).toEqual({ villager: counts.villager, wolf: counts.wolf });
		expect(misdealt({ ...SETUP, counts: gone })).toBeUndefined();
	});

	it('has the host pick any number of every type where nothing is said', () => {
		expect(hostPicks(['villager', 'wolf'], 20).wolf).toEqual({ kind: 'range', min: 0, max: 20 });
	});
});
