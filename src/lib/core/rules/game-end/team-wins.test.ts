/**
 * An alignment wins when every one of its game-file conditions holds (`parts/alignments.ts`),
 * with Blood on the Clocktower's characters standing in for a game whose good team must remove
 * two character types: Ultimate Werewolf's villagers need the Werewolves and the Vampires dead
 * (https://board-games.fandom.com/wiki/Ultimate_Werewolf/Roles).
 */
import { describe, expect, it, vi } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { gameEnds } from './game-end.ts';

// Set once the fixtures, which read rulesets too, have loaded.
const used = vi.hoisted(() => ({ ruleset: undefined as Ruleset | undefined }));

vi.mock('#lib/core/data/ruleset/index.ts', async (original) => {
	const actual = await original<typeof import('#lib/core/data/ruleset/index.ts')>();
	return {
		...actual,
		rulesetOf: (...of: Parameters<typeof actual.rulesetOf>) =>
			used.ruleset ?? actual.rulesetOf(...of)
	};
});

used.ruleset = {
	...MAIN_GAME,
	alignments: [
		{
			id: 'good',
			name: 'Good',
			informed: false,
			win: [{ eliminatedTag: 'demon' }, { eliminatedTag: 'outsider' }]
		},
		{ id: 'evil', name: 'Evil', informed: true, win: [{ aliveAtMost: 2 }] }
	]
};

const dead =
	(i: number) =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause: 'demon' });

const goodWins = (cast: string[], ...steps: ((s: string[]) => Command)[]) =>
	gameEnds(castGame(cast, ...steps).session.game, characters).filter((e) => e.winner === 'good');

describe('a team that must remove two character types', () => {
	const cast = [
		'barkeep',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'folkhero',
		'apothecary',
		'outlaw'
	];

	it('has not won while one of them lives', () => {
		expect(goodWins(cast, dead(6))).toEqual([]);
		expect(goodWins(cast, dead(4))).toEqual([]);
	});

	it('wins once both are dead', () => {
		expect(goodWins(cast, dead(6), dead(4))).toHaveLength(1);
	});

	it('wins without a type nobody was dealt', () => {
		const noOutsider = [
			'barkeep',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'saloonowner',
			'apothecary',
			'outlaw'
		];
		expect(goodWins(noOutsider, dead(6))).toHaveLength(1);
	});
});
