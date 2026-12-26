import { describe, expect, it } from 'vitest';
import {
	CROSSED_WIRES,
	IMPOSTER,
	SKETCHY_CHARACTER
} from '#lib/core/testing/games/game-files.test-support.ts';
import { WORD_LISTS } from '#lib/core/testing/word-games/lists.ts';
import { mergeLists } from './word-lists.ts';

describe('word lists', () => {
	it('each has an id, a name and at least a word grid of different words', () => {
		for (const list of WORD_LISTS) {
			expect(list.id).toMatch(/^[a-z-]+$/);
			expect(list.name).not.toBe('');
			expect(list.words.length).toBeGreaterThanOrEqual(16);
			expect(new Set(list.words.map((w) => w.toLowerCase())).size).toBe(list.words.length);
		}
		expect(new Set(WORD_LISTS.map((l) => l.id)).size).toBe(WORD_LISTS.length);
	});

	it('generated words join the own list of the same id, after its words', () => {
		const merged = mergeLists(
			[{ id: 'animals', name: 'Animals', words: ['Owl', 'Bee'] }],
			[
				{ id: 'animals', name: 'Animals', words: ['Dog', 'owl'] },
				{ id: 'movies', name: 'Movies', words: ['Jaws'] }
			]
		);
		expect(merged).toEqual([
			{ id: 'animals', name: 'Animals', words: ['Owl', 'Bee', 'Dog'] },
			{ id: 'movies', name: 'Movies', words: ['Jaws'] }
		]);
	});

	it('has the list each game’s setup starts with', () => {
		for (const { id, word } of [IMPOSTER, CROSSED_WIRES, SKETCHY_CHARACTER])
			expect(
				WORD_LISTS.map((l) => l.id),
				id
			).toContain(word.list);
	});
});
