import { describe, expect, it } from 'vitest';
import { timeText } from './time-text.ts';

const HOUR = 3_600_000;
const left = (ms: number) =>
	timeText({ durationMs: 72 * HOUR, elapsedMs: 72 * HOUR - ms, mode: 'down', slow: true }, 0);

describe('the time on a shared timer', () => {
	it('is in hours for a slow game, then in minutes for the last two', () => {
		expect(left(48 * HOUR)).toBe('48 h');
		expect(left(18.8 * HOUR)).toBe('19 h');
		expect(left(2 * HOUR)).toBe('2 h');
		expect(left(1.5 * HOUR)).toBe('90 min');
		expect(left(1)).toBe('1 min');
		expect(left(0)).toBe('0 min');
	});

	it('is a clock at the usual pace', () => {
		expect(timeText({ durationMs: 270_000, elapsedMs: 0, mode: 'down' }, 0)).toBe('4:30');
	});
});
