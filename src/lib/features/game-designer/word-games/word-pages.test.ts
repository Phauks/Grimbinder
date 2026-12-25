import { wordRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readPages } from '../table/read-pages.test-support.ts';
import { wordPages } from './word-pages.ts';

const pagesOf = (id: Parameters<typeof wordRules>[0]) =>
	readPages(wordPages(wordRules(id), [{ id: 'a', name: 'A', line: 'win when it ends' }]));

describe('the pages of How it plays for a secret word game', () => {
	it('come in the order it is played', () => {
		for (const id of ['imposter', 'crossed-wires', 'sketchy-character'] as const)
			expect(pagesOf(id).ids).toEqual(['setup', 'deal', 'clues', 'vote', 'over']);
	});

	it('start each title and line with a capital, whoever they are about', () => {
		for (const id of ['imposter', 'crossed-wires', 'sketchy-character'] as const)
			expect(pagesOf(id).texts.filter((text) => /^\p{Ll}/u.test(text))).toEqual([]);
	});

	it('one vote a round shows the cards and ends it', () => {
		const game = pagesOf('imposter');
		expect(game.cards('vote')).toContain('shown');
		expect(game.cards('vote')).not.toContain('goesOn');
		expect(game.rows('vote', 'vote')).toEqual({
			How: 'All at once',
			'If it ties': 'No one is caught'
		});
	});

	it('votes until a side has won put players out, and may let one guess', () => {
		const game = pagesOf('crossed-wires');
		expect(game.cards('vote')).toEqual(['vote', 'out', 'guess', 'goesOn']);
		expect(game.step('vote', 'guess')?.title).toBe('The Dead Line may guess the word');
		expect(game.step('clues', 'first')?.line).toBe('At random, but never the Dead Line');
		expect(game.step('deal', 'look')?.line).toContain('near word');
	});

	it('a drawing has someone write the word and lines for clues', () => {
		const game = pagesOf('sketchy-character');
		expect(game.cards('deal')[0]).toBe('writer');
		expect(game.step('clues', 'clue')?.line).toBe('One line on a drawing');
	});

	it('the end says how each side wins', () => {
		expect(pagesOf('imposter').step('over', 'a')?.line).toBe('Win when it ends');
	});
});
