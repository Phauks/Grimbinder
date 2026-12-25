import { describe, expect, it } from 'vitest';
import { motionFor, parseUnlockChoice, UNLOCK_MOTIONS } from './unlock-motions.ts';

describe('motionFor', () => {
	it('plays the one chosen', () => {
		expect(motionFor('doors', 'doors')).toBe('doors');
	});

	it('at random never plays the same one twice in a row', () => {
		for (const last of UNLOCK_MOTIONS) {
			const next = Array.from({ length: 10 }, (_, i) => motionFor('random', last, () => i / 10));
			expect(next).not.toContain(last);
			expect(new Set(next).size).toBe(UNLOCK_MOTIONS.length - 1);
		}
	});

	it('reads anything else as no choice', () => {
		expect(parseUnlockChoice('sparks')).toBe('sparks');
		expect(parseUnlockChoice('random')).toBe('random');
		expect(parseUnlockChoice('explosion')).toBeUndefined();
	});
});
