import { describe, expect, it } from 'vitest';
import { around, findWords, markedRun, pageText } from './page-text.ts';

const runs = [
	{ text: 'Place a city', ends: true },
	{ text: 'next to an oc-', ends: true },
	{ text: 'ean. Then draw ' },
	{ text: 'a card.' }
];

describe('the words of a page', () => {
	it('joins lines, and the words they split', () => {
		expect(pageText(runs)).toEqual({
			text: 'Place a city next to an ocean. Then draw a card.',
			starts: [0, 13, 26, 41]
		});
	});

	it('keeps a hyphen that belongs to its word', () => {
		expect(pageText([{ text: 'Non-', ends: true }, { text: 'Player' }]).text).toBe('Non- Player');
		expect(pageText([{ text: '2-', ends: true }, { text: 'player' }]).text).toBe('2- player');
	});

	it('finds words over the end of a line, in any case', () => {
		const { text } = pageText(runs);
		expect(findWords(text, ' CITY  next')).toEqual([{ from: 8, to: 17 }]);
		expect(findWords(text, 'a').length).toBe(7);
		expect(findWords(text, '. then')).toEqual([{ from: 29, to: 35 }]);
		expect(findWords(text, '  ')).toEqual([]);
	});

	it('shows a hit among its words', () => {
		const text = 'one two three four five six seven eight nine ten eleven';
		expect(around(text, findWords(text, 'nine')[0])).toEqual({
			before: 'three four five six seven eight ',
			hit: 'nine',
			after: ' ten eleven'
		});
	});

	it('marks the part of each run a hit is in', () => {
		const { text, starts } = pageText(runs);
		const hits = findWords(text, 'ocean');
		const marked = runs.map((run, at) => markedRun(run, starts[at], hits));
		expect(marked[1]).toEqual([
			{ text: 'next to an ', hit: false },
			{ text: 'oc-', hit: true }
		]);
		expect(marked[2][0]).toEqual({ text: 'ean', hit: true });
		expect(marked[3]).toEqual([{ text: 'a card.', hit: false }]);
	});
});
