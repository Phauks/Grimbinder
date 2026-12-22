import { describe, expect, it } from 'vitest';
import { codeInHash, shownCode } from './beta-link.ts';

describe('a beta link', () => {
	it('carries its code in the hash', () => {
		expect(codeInHash('#beta=K7QW4MNT')).toBe('K7QW4MNT');
		expect(codeInHash('#beta=nope')).toBeUndefined();
		expect(codeInHash('#versions')).toBeUndefined();
	});

	it('shows the code in two groups', () => {
		expect(shownCode('K7QW4MNT')).toBe('K7QW 4MNT');
	});
});
