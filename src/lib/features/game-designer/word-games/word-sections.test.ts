import { describe, expect, it } from 'vitest';
import { WORD_GUIDE } from '#lib/core/modes/format-guide.ts';
import { sectionOf } from './word-sections.ts';

describe('sectionOf', () => {
	it('puts each problem in the section that shows its setting', () => {
		expect(sectionOf('game.alignments[0].name')).toBe('game.alignments');
		expect(sectionOf('game.types[2].one')).toBe('game.types');
		expect(sectionOf('game.word.list')).toBe('game.word');
		expect(sectionOf('game.clues.rounds.first')).toBe('game.clues');
		expect(sectionOf('game.vote.points')).toBe('game.vote');
	});

	it('puts who is dealt what in Cards, wherever the file keeps it', () => {
		expect(sectionOf('game.types')).toBe('game.cards');
		expect(sectionOf('game.types[1].card')).toBe('game.cards');
		expect(sectionOf('game.types[1].count.least')).toBe('game.cards');
		expect(sectionOf('game.setup.min')).toBe('game.cards');
	});

	it('puts what the table reads at the end in Vote and points', () => {
		expect(sectionOf('game.alignments[0].winLine')).toBe('game.vote');
	});

	it('leaves the file’s own details to Details', () => {
		expect(sectionOf('name')).toBeUndefined();
	});

	it('has a section for every object of the format', () => {
		const homeless = WORD_GUIDE.filter(
			({ path }) => path !== 'game' && path.startsWith('game') && !sectionOf(path)
		);
		expect(homeless.map((o) => o.path)).toEqual([]);
	});
});
