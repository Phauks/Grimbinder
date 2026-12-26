import { describe, expect, it } from 'vitest';
import {
	MAX_DETAILS,
	MAX_DETAIL_LABEL,
	MAX_SHOWN_ACHIEVEMENTS,
	MAX_TAGLINE,
	parseDetails,
	parseProfileWords,
	parseShownAchievements,
	parseTagline,
	sameAchievements,
	sameDetails
} from './index.ts';
import { readSharedLook } from './look.ts';

describe('profile words', () => {
	it('keeps a tag-line on one line, trimmed and capped', () => {
		expect(parseTagline('  Always   the\nEmpath ')).toBe('Always the Empath');
		expect(parseTagline('   ')).toBeUndefined();
		expect(parseTagline(42)).toBeUndefined();
		expect(parseTagline('x'.repeat(MAX_TAGLINE + 5))).toHaveLength(MAX_TAGLINE);
	});

	it('keeps details with both a label and text, up to the limit', () => {
		expect(parseDetails('nope')).toBeUndefined();
		expect(parseDetails([])).toBeUndefined();
		expect(
			parseDetails([
				{ label: 'Favorite script', text: 'Trouble Brewing' },
				{ label: 'Empty', text: '  ' },
				{ label: '', text: 'No label' },
				null,
				{ label: 'L'.repeat(MAX_DETAIL_LABEL + 3), text: 'Long label' }
			])
		).toEqual([
			{ label: 'Favorite script', text: 'Trouble Brewing' },
			{ label: 'L'.repeat(MAX_DETAIL_LABEL), text: 'Long label' }
		]);
		const many = Array.from({ length: MAX_DETAILS + 2 }, (_, i) => ({ label: `L${i}`, text: 't' }));
		expect(parseDetails(many)).toHaveLength(MAX_DETAILS);
	});

	it('leaves out the parts a player wrote nothing for', () => {
		expect(parseProfileWords({})).toEqual({});
		expect(parseProfileWords({ tagline: 'Hi', details: [] })).toEqual({ tagline: 'Hi' });
	});

	it('leaves out a part with a stopped word, even in a text that looks like an address', () => {
		const bad = ['f4gg', 'ot'].join('');
		const page = 'https://example.com/table-42';
		expect(readSharedLook({ links: [page] }).links).toEqual([page]);
		expect(readSharedLook({ links: [page, `https://example.com/${bad}`] }).links).toBeUndefined();
		const details = [{ label: 'Home group', text: `the-${bad}-table` }];
		expect(readSharedLook({ details }).look.details).toBeUndefined();
		expect(parseProfileWords({ tagline: 'Hi', details })).toEqual({ tagline: 'Hi' });
	});

	it('compares details in order', () => {
		const a = [{ label: 'A', text: '1' }];
		expect(sameDetails(undefined, [])).toBe(true);
		expect(sameDetails(a, [{ label: 'A', text: '1' }])).toBe(true);
		expect(sameDetails(a, [{ label: 'A', text: '2' }])).toBe(false);
		expect(sameDetails(a, undefined)).toBe(false);
	});

	it('keeps shown achievements with a name, set and game, up to the limit', () => {
		const good = { name: 'Good listener', set: 'Firsts', game: 'botc', character: 'empath' };
		expect(parseShownAchievements('nope')).toBeUndefined();
		expect(
			parseShownAchievements([
				good,
				{ name: 'No set', game: 'botc' },
				{ name: '  Spaced   out ', set: 'Firsts', game: 'werewolf', character: 7 }
			])
		).toEqual([good, { name: 'Spaced out', set: 'Firsts', game: 'werewolf' }]);
		const many = Array.from({ length: MAX_SHOWN_ACHIEVEMENTS + 2 }, () => good);
		expect(parseShownAchievements(many)).toHaveLength(MAX_SHOWN_ACHIEVEMENTS);
		expect(parseProfileWords({ achievements: [good] })).toEqual({ achievements: [good] });
	});

	it('compares shown achievements in order', () => {
		const a = [{ name: 'A', set: 'S', game: 'botc' }];
		expect(sameAchievements(undefined, [])).toBe(true);
		expect(sameAchievements(a, [{ name: 'A', set: 'S', game: 'botc' }])).toBe(true);
		expect(sameAchievements(a, [{ name: 'A', set: 'S', game: 'botc', character: 'imp' }])).toBe(
			false
		);
	});
});
