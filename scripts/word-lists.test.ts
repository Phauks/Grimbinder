import { describe, expect, it } from 'vitest';
import {
	playable,
	rank,
	readSenses,
	readTags,
	readSynsets,
	synsetOf,
	tidyWord,
	titleOf,
	wordsUnder
} from './lib/word-lists.ts';

// A tiny WordNet in its own file format (wndb(5)): animal > dog > puppy, animal > cat,
// and "dog" also a second, rarer sense elsewhere.
const DATA_NOUN = [
	'  1 This software and database is being provided ...',
	'00000001 05 n 01 animal 0 002 ~ 00000002 n 0000 ~ 00000003 n 0000 | a living thing',
	'00000002 05 n 01 dog 0 001 ~ 00000004 n 0000 | a pet',
	'00000003 05 n 02 cat 0 house_cat 0 000 | another pet',
	'00000004 05 n 01 puppy 0 000 | a young dog',
	'00000005 05 n 01 dog 0 000 | a dull man'
].join('\n');
const INDEX_NOUN = [
	'  1 This software and database is being provided ...',
	'animal n 1 1 ~ 1 0 00000001',
	'dog n 2 1 ~ 2 0 00000002 00000005',
	'cat n 1 0 1 0 00000003',
	'house_cat n 1 0 1 0 00000003',
	'puppy n 1 0 1 0 00000004'
].join('\n');

describe('word list generator', () => {
	const synsets = readSynsets(DATA_NOUN);
	const senses = readSenses(INDEX_NOUN);

	it('reads WordNet synsets, their words and what lies under them', () => {
		expect(synsets.get('00000001')).toEqual({ words: ['animal'], under: ['00000002', '00000003'] });
		expect(synsets.get('00000003')?.words).toEqual(['cat', 'house_cat']);
		expect(senses.get('dog')).toEqual(['00000002', '00000005']);
		expect(synsetOf(senses, 'dog.n.02')).toBe('00000005');
		expect(() => synsetOf(senses, 'wolf.n.01')).toThrow();
	});

	it('keeps single words under a root, at least minDepth down, by their first sense', () => {
		const root = [synsetOf(senses, 'animal.n.01')];
		expect(wordsUnder(synsets, senses, root, 1).sort()).toEqual(['cat', 'dog', 'puppy']);
		expect(wordsUnder(synsets, senses, root, 2)).toEqual(['puppy']);
	});

	it('reads how often each noun sense was tagged', () => {
		const tags = readTags(
			[
				'batman%1:18:00:: 09863124 1 0',
				'chair%1:06:00:: 03005231 1 35',
				'run%2:38:00:: 01926311 1 72'
			].join('\n')
		);
		expect(tags.get('batman 09863124')).toBe(0);
		expect(tags.get('chair 03005231')).toBe(35);
		expect(tags.has('run 01926311')).toBe(false);
	});

	it('tidies a word and keeps only playable ones', () => {
		expect(tidyWord('hot_dog')).toBe('Hot dog');
		expect(tidyWord('Titanic_(1997_film)')).toBe('Titanic');
		expect(tidyWord('Tulsa,_Oklahoma', true)).toBe('Tulsa');
		expect(tidyWord('Washington,_D.C.', true)).toBe('Washington, D.C.');
		expect(tidyWord('Tulsa,_Oklahoma')).toBe('Tulsa, Oklahoma');
		expect(titleOf('https://en.wikipedia.org/wiki/Schindler%27s_List')).toBe("Schindler's_List");
		expect(playable('Lord of the Rings')).toBe(true);
		expect(playable('The Lord of the Rings')).toBe(false);
		expect(playable('Q42')).toBe(false);
		expect(playable('Apollo 13')).toBe(true);
		expect(playable('2001: A Space Odyssey')).toBe(false);
	});

	it('ranks by views, drops the unknown, repeats and blocked words, and keeps the best', () => {
		const views = new Map([
			['Dog', 900],
			['Cat', 700],
			['Puppy', 50],
			['Cat_(film)', 800],
			['Wolf', 600]
		]);
		const ranked = rank(
			[
				{ word: 'Dog', title: 'Dog' },
				{ word: 'Cat', title: 'Cat' },
				{ word: 'Puppy', title: 'Puppy' },
				{ word: 'Cat', title: 'Cat_(film)' },
				{ word: 'Wolf', title: 'Wolf' },
				{ word: 'Fox' }
			],
			views,
			{ minViews: 100, size: 2, block: new Set(['dog']) }
		);
		expect(ranked.map((r) => [r.word, r.views])).toEqual([
			['Cat', 800],
			['Wolf', 600]
		]);
	});
});
