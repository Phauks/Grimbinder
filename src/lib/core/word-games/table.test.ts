/** What the secret word games share: names, word sources and the draw. */
import { describe, expect, it } from 'vitest';
import { listed, QUESTION_KINDS } from '#lib/core/testing/word-games/lists.ts';
import {
	cleanWords,
	drawWords,
	OWN_WORDS,
	playersProblem,
	sameWord,
	sourceName,
	sourceWords
} from './table.ts';

describe('word game table', () => {
	it('trims the host’s words and drops blanks and repeats', () => {
		expect(cleanWords([' Moon', 'MOON', '', 'Sun '])).toEqual(['Moon', 'Sun']);
	});

	it('needs 3 to 20 players, each with their own name', () => {
		expect(playersProblem(['A', 'B'])).toBe('players');
		expect(playersProblem(['A', 'b', 'B'])).toBe('names');
		expect(playersProblem(['A', ' ', 'C'])).toBe('names');
		expect(playersProblem(['A', 'B', 'C'])).toBeUndefined();
	});

	it('reads the words and name of a list or the host’s own words', () => {
		expect(sourceWords(OWN_WORDS, [' Sun', 'sun'])).toEqual(['Sun']);
		const { pack } = listed('places');
		expect(sourceWords('places', undefined, pack)?.length).toBe(20);
		expect(sourceWords('nope', undefined)).toBeUndefined();
		expect(sourceName('places', pack)).toBe('Places');
		expect(sourceName(OWN_WORDS)).toBeUndefined();
	});

	it('knows a word again in capitals, with or without its accents', () => {
		const answers = QUESTION_KINDS.flatMap((k) => k.questions).map((q) => q.answer);
		expect(answers.filter((a) => !sameWord(a.toUpperCase(), a))).toEqual([]);
		expect(answers.filter((a) => !sameWord(a.toLowerCase(), a))).toEqual([]);
		expect(sameWord('Istiklal Marsi', 'İstiklâl Marşı')).toBe(true);
		expect(sameWord('Straße', 'strasse')).toBe(true);
		expect(sameWord('Sun', 'Son')).toBe(false);
	});

	it('draws different unplayed words, starting over once the source runs out', () => {
		const words = ['A', 'B', 'C'];
		const first = drawWords(words, [], 2, () => 0);
		expect(first).toEqual({ words: ['A', 'B'], used: ['A', 'B'] });
		const second = drawWords(words, first.used, 2, () => 0);
		expect(second).toEqual({ words: ['A', 'B'], used: ['A', 'B'] });
		expect(drawWords(words, ['A'], 2, () => 0)).toEqual({
			words: ['B', 'C'],
			used: ['A', 'B', 'C']
		});
	});
});
