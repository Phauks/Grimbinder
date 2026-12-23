import { describe, expect, it } from 'vitest';
import type { CountRule } from '#lib/core/data/ruleset/deal-counts.ts';
import { ruleWords, spanWords } from './rule-words.ts';

describe('a count’s rule in words', () => {
	it.each<[CountRule | undefined, string]>([
		[undefined, 'None'],
		[{ kind: 'rest' }, 'Everyone else'],
		[{ kind: 'same', count: 1 }, 'Always 1'],
		[{ kind: 'same', count: 0 }, 'None'],
		[
			{ kind: 'steps', start: 1, from: 10, every: 3 },
			'1, then 1 more at 10 players and every 3 after'
		],
		[
			{ kind: 'steps', start: 1, from: 6, every: 1, most: 3 },
			'1, then 1 more at 6 players and every player after, 3 at most'
		],
		[{ kind: 'steps', start: 0, from: 10 }, 'None, then 1 from 10 players'],
		[{ kind: 'share', per: 4 }, '1 for every 4 players'],
		[{ kind: 'range', min: 0, max: 1 }, 'Moderator picks, 0 or 1'],
		[{ kind: 'range', min: 1, max: 3 }, 'Moderator picks, 1 to 3'],
		[{ kind: 'each', counts: { '5': 0 } }, 'Set for each player count']
	])('says %j as %s', (rule, words) => {
		expect(ruleWords(rule, 'Moderator')).toBe(words);
	});

	it('says a span as one number, or two', () => {
		expect(spanWords({ least: 2, most: 2 })).toBe('2');
		expect(spanWords({ least: 0, most: 1 })).toBe('0 or 1');
		expect(spanWords({ least: 2, most: 5 })).toBe('2 to 5');
	});
});
