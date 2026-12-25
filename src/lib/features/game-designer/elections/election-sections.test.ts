import { describe, expect, it } from 'vitest';
import { ELECTION_GUIDE } from '#lib/core/modes/format-guide.ts';
import { fieldAt } from '../table/table-fields.ts';
import { sectionOf } from './election-sections.ts';

describe('sectionOf', () => {
	it('puts each problem in the section that shows its setting', () => {
		expect(sectionOf('game.types[2].alignment')).toBe('game.types');
		expect(sectionOf('game.election.words.leader')).toBe('game.election');
		expect(sectionOf('game.election.policies.tracks[0].powers')).toBe('game.election.policies');
		expect(sectionOf('game.election.quests.sizes')).toBe('game.election.quests');
	});

	it('puts every way to win in Ways to win, wherever the file keeps it', () => {
		expect(sectionOf('game.election.failLimitWins')).toBe('game.wins');
		expect(sectionOf('game.election.policies.killedWin.role')).toBe('game.wins');
		expect(sectionOf('game.election.quests.lastChance')).toBe('game.wins');
	});

	it('leaves the file’s own details to Details', () => {
		expect(sectionOf('name')).toBeUndefined();
	});

	it('has a section for every object of the format', () => {
		const homeless = ELECTION_GUIDE.filter(
			({ path }) => path !== 'game' && path.startsWith('game') && !sectionOf(path)
		);
		expect(homeless.map((o) => o.path)).toEqual([]);
	});
});

describe('fieldAt', () => {
	it('finds a setting as the format lists it', () => {
		expect(fieldAt(ELECTION_GUIDE, 'game.types', 'one').name).toBe('one');
		expect(() => fieldAt(ELECTION_GUIDE, 'game.types', 'none')).toThrow(
			'no setting game.types.none'
		);
	});
});
