import { describe, expect, it } from 'vitest';
import { givenGroups, givenNow, givenUntil } from './given-plan.ts';

const given = (reason: string, until: number | null = null) => ({
	given: { until, reason, at: 1 }
});

describe('Pro given free', () => {
	it('lasts until it ends, or for good', () => {
		expect(givenNow(undefined, 5)).toBe(false);
		expect(givenNow(given('Testing', 10).given, 9)).toBe(true);
		expect(givenNow(given('Testing', 10).given, 10)).toBe(false);
		expect(givenNow(given('Testing').given, 10)).toBe(true);
	});

	it('ends with a day, the same one for all who are given it that day', () => {
		const morning = Date.UTC(2026, 11, 24, 8);
		expect(givenUntil(30, morning)).toBe(Date.UTC(2027, 0, 24));
		expect(givenUntil(30, morning + 5)).toBe(givenUntil(30, morning));
		expect(givenUntil(null, morning)).toBeNull();
	});

	it('groups people by what it thanks them for, with one end when they share it', () => {
		const [ann, bo, cy, dee] = [given('Testing', 9), given('Maps'), given('Testing', 9), {}];
		expect(givenGroups([ann, bo, cy, dee])).toEqual([
			{ reason: 'Maps', people: [bo], until: null },
			{ reason: 'Testing', people: [ann, cy], until: 9 }
		]);
		expect(givenGroups([ann, given('Testing')])[0].until).toBeUndefined();
	});
});
