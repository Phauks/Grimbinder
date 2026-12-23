import { describe, expect, it } from 'vitest';
import { PUBLIC_LANGUAGES } from '#lib/core/sync/public-games.ts';
import { languageOptions, startText } from './public-game-text.ts';

/** Local times, so the day test holds in every time zone. */
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const at = (day: number, hour: number, minute = 0) =>
	new Date(2026, 11, day, hour, minute).getTime();

describe('when a listed game starts', () => {
	it('says now, minutes or whole hours while it is near', () => {
		expect(startText(undefined, NOW)).toBe('Now');
		expect(startText(at(18, 12, 30), NOW)).toMatch(/30/);
		expect(startText(at(18, 14), NOW)).toMatch(/2/);
	});

	it('gives the time later today, without a day', () => {
		const text = startText(at(18, 20, 15), NOW);
		expect(text).toMatch(/8:15/);
		expect(text).not.toMatch(/Fri/);
	});

	it('gives the day and time on a later day, without throwing', () => {
		const text = startText(at(19, 20, 15), NOW);
		expect(text).toMatch(/Sat/);
		expect(text).toMatch(/8:15/);
	});
});

describe('the languages a room may be in', () => {
	it('names each in its own words, in alphabetical order', () => {
		const labels = languageOptions().map((o) => o.label);
		expect(labels).toHaveLength(PUBLIC_LANGUAGES.length);
		expect(labels).toContain('Deutsch');
		expect(labels).toContain('Español');
		expect([...labels].sort((a, b) => a.localeCompare(b))).toEqual(labels);
	});
});
