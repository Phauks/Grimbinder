import { describe, expect, it } from 'vitest';
import { NIGHT_GUIDE } from '#lib/core/modes/format-guide.ts';
import { sectionOf } from './night-sections.ts';

describe('sectionOf', () => {
	it('puts each problem in the section that shows its setting', () => {
		expect(sectionOf('game.alignments[0].name')).toBe('game.alignments');
		expect(sectionOf('game.types[2].ability')).toBe('game.types');
		expect(sectionOf('game.setup.counts.5.thief')).toBe('game.setup');
		expect(sectionOf('game.night.cards.wakes[0].copies')).toBe('game.night');
	});

	it('puts every way to win in Ways to win, wherever the file keeps it', () => {
		expect(sectionOf('game.vote.least')).toBe('game.wins');
		expect(sectionOf('game.alignments[0].wins[1][0].dies')).toBe('game.wins');
		expect(sectionOf('game.alignments[0].winLine')).toBe('game.wins');
		expect(sectionOf('game.types[3].alsoWins')).toBe('game.wins');
	});

	it('leaves the file’s own details to Details', () => {
		expect(sectionOf('name')).toBeUndefined();
	});

	it('has a section for every object of the format', () => {
		const homeless = NIGHT_GUIDE.filter(
			({ path }) => path !== 'game' && path.startsWith('game') && !sectionOf(path)
		);
		expect(homeless.map((o) => o.path)).toEqual([]);
	});
});
