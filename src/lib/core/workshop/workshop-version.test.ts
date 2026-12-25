import { describe, expect, it } from 'vitest';
import {
	FIRST_VERSION,
	nextVersion,
	playsWith,
	updateOf,
	versionLabel
} from './workshop-version.ts';

const AT = (first: number, second = 0, third = 0) => first * 1_000_000 + second * 1000 + third;

describe('version numbers', () => {
	it('count on by who needs the update', () => {
		expect(versionLabel(FIRST_VERSION)).toBe('1.0');
		const was = AT(2, 4);
		expect(versionLabel(nextVersion(was, 'everyone'))).toBe('3.0');
		expect(versionLabel(nextVersion(was, 'storyteller'))).toBe('2.5');
		expect(versionLabel(nextVersion(was, 'fix'))).toBe('2.4.1');
		expect(versionLabel(nextVersion(AT(2, 4, 1), 'fix'))).toBe('2.4.2');
		expect(versionLabel(nextVersion(AT(2, 4, 1), 'storyteller'))).toBe('2.5');
	});

	it('say who they were for, and sort as numbers', () => {
		expect([AT(3), AT(2, 5), AT(2, 4, 1)].map(updateOf)).toEqual([
			'everyone',
			'storyteller',
			'fix'
		]);
		expect(AT(3)).toBeGreaterThan(AT(2, 999, 999));
	});

	it('let a player join unless their first number is older', () => {
		expect(playsWith(AT(2, 3), AT(2, 5, 1))).toBe(true);
		expect(playsWith(AT(3), AT(2, 5))).toBe(true);
		expect(playsWith(AT(2, 9), AT(3))).toBe(false);
		expect(playsWith(1, FIRST_VERSION)).toBe(false);
	});
});
