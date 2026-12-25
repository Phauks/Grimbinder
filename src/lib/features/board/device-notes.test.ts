import { describe, expect, it } from 'vitest';
import { nightUnderway, parseBankCopies, parseStageStarts, suggestNames } from './device-notes.ts';

describe('suggestNames', () => {
	const past = ['Sam', 'Alex', 'Samira', 'Jess', 'Rosa'];
	it('suggests names starting with the text first, then containing it', () => {
		expect(suggestNames(past, 'sa', [])).toEqual(['Sam', 'Samira', 'Rosa']);
	});
	it('leaves out names already on another seat and the exact name typed', () => {
		expect(suggestNames(past, '', ['alex'])).toEqual(['Sam', 'Samira', 'Jess', 'Rosa']);
		expect(suggestNames(past, 'Sam', [])).toEqual(['Samira']);
	});
	it('offers a name once, where it first appears, when lists are joined', () => {
		expect(suggestNames(['Jess', 'Ana', ...past], '', [])).toEqual(
			['Jess', 'Ana', 'Sam', 'Alex', 'Samira', 'Rosa'].slice(0, 6)
		);
	});
});

describe('parseBankCopies', () => {
	it('keeps whole counts above none, and ignores anything else', () => {
		expect([...parseBankCopies({ a: 2, b: 0, c: 1.5, d: '3', e: -1 })]).toEqual([['a', 2]]);
		expect(parseBankCopies(['a']).size).toBe(0);
		expect(parseBankCopies(null).size).toBe(0);
	});
});

describe('nightUnderway', () => {
	it("is tonight's ticked steps, since the last new day", () => {
		expect(nightUnderway({ done: ['2:other:dusk'], day: 2 }, 2)).toBe(true);
		expect(nightUnderway({ done: ['1:other:dusk'], day: 1 }, 2)).toBe(false);
		expect(nightUnderway({ done: [] }, 2)).toBe(false);
	});
	it('leaves an ended game on its day when only Dusk is ticked (Trevor, 2026-10-24)', () => {
		expect(nightUnderway({ done: ['2:other:dusk'], day: 2 }, 2, true)).toBe(false);
		expect(nightUnderway({ done: ['2:other:dusk', '2:other:outlaw'], day: 2 }, 2, true)).toBe(true);
	});
});

describe('parseStageStarts', () => {
	it('keeps when the game and each later night began, and ignores anything else', () => {
		const starts = { game: 100, nights: { 2: 300, 3: 500 } };
		expect(parseStageStarts(JSON.parse(JSON.stringify(starts)))).toEqual(starts);
		expect(parseStageStarts({ game: '1', nights: { 1: 5, 2: -1, 3: null } })).toEqual({
			nights: {}
		});
		expect(parseStageStarts(undefined)).toEqual({ nights: {} });
	});
});
