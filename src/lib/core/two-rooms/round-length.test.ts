import { describe, expect, it } from 'vitest';
import { parseRoundLength, roundLengthText } from './round-length.ts';

describe('round length', () => {
	it('reads minutes, or minutes and seconds', () => {
		expect(parseRoundLength('3')).toBe(180);
		expect(parseRoundLength(' 2:30 ')).toBe(150);
		expect(parseRoundLength('0:45')).toBe(45);
		expect(parseRoundLength('12:05')).toBe(725);
	});

	it('reads nothing else', () => {
		expect(parseRoundLength('')).toBeUndefined();
		expect(parseRoundLength('2:75')).toBeUndefined();
		expect(parseRoundLength('two')).toBeUndefined();
		expect(parseRoundLength('1.5')).toBeUndefined();
	});

	it('writes what it reads', () => {
		expect(roundLengthText(150)).toBe('2:30');
		expect(roundLengthText(180)).toBe('3:00');
		expect(parseRoundLength(roundLengthText(725))).toBe(725);
	});
});
