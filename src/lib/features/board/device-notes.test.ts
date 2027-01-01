import { describe, expect, it } from 'vitest';
import { parseBankCopies, suggestNames } from './device-notes.ts';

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
