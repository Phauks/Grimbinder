import { describe, expect, it } from 'vitest';
import { monthSpan, signMonths, type MonthRecord, type UsageNumbers } from './usage-protocol.ts';
import { NO_RECORD, signsOf } from './usage-signs.ts';

const signs = (numbers: UsageNumbers, record?: Partial<MonthRecord>) =>
	signsOf(numbers, { ...NO_RECORD, ...record }).map(({ sign }) => sign);

describe('what is worth a look', () => {
	it('is only what goes over its limit', () => {
		expect(
			signs({ calls: 100e9, limited: 20, refused: 10 }, { reporters: 2, takenDown: 1 })
		).toEqual([]);
		expect(
			signs({ calls: 101e9, limited: 21, refused: 11 }, { reporters: 3, takenDown: 2 })
		).toEqual(['calls', 'limited', 'reported', 'refused', 'taken-down']);
	});

	it('is not storage, emails or the Helper, which cost next to nothing', () => {
		expect(signs({ files: 5e12, items: 5e12, emails: 1e6, helper: 1e6, rooms: 1e6 })).toEqual([]);
	});

	it('stays away once it looked fine, until it grows a lot', () => {
		expect(signs({ refused: 30, 'cleared-refused': 15 })).toEqual([]);
		expect(signs({ refused: 31, 'cleared-refused': 15 })).toEqual(['refused']);
		expect(signs({ 'cleared-reported': 3 }, { reporters: 3 })).toEqual([]);
		expect(signs({ 'cleared-reported': 3 }, { reporters: 4 })).toEqual(['reported']);
	});
});

describe('the months looked at', () => {
	it('keep the last one for a week', () => {
		expect(signMonths(Date.UTC(2027, 0, 7))).toEqual(['2027-01', '2026-12']);
		expect(signMonths(Date.UTC(2027, 0, 9))).toEqual(['2027-01']);
	});
	it('run from the first moment to the next one', () => {
		expect(monthSpan('2026-12')).toEqual([Date.UTC(2026, 11, 1), Date.UTC(2027, 0, 1)]);
	});
});
