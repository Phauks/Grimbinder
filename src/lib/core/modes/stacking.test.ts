/**
 * Game modes stack as special rules do (Trevor, 2026-12-17: "allow stacking rules until there
 * is potential unavoidable overlap, and show storytellers the conflicts"): every part two
 * picks set differently is a conflict the earlier pick wins, and a part only one sets plays.
 */
import { describe, expect, it } from 'vitest';
import { clashes, combineRules, withRules } from './combine.ts';
import { STANDARD } from './registry.ts';
import { modeById } from '#lib/core/testing/game-modes/index.ts';
import { GAME_MODE_FORMAT, SPECIAL_RULE_FORMAT, type GameMode, type SpecialRule } from './types.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const sushi = modeById('sushi-buffet')!;
const whale = modeById('whale-buffet')!;

const werewolfMode = (id: string, game: GameMode['game']): GameMode => ({
	format: GAME_MODE_FORMAT,
	id,
	name: id,
	games: [{ id: 'werewolf', version: WEREWOLF.version }],
	sources: [],
	setup: {},
	game
});

describe('stacking game modes', () => {
	it('lists each part two modes set differently, and keeps the earlier pick’s', () => {
		const { setup, conflicts } = combineRules(sushi, [whale]);
		const parts = conflicts.map((c) => c.part);
		expect(parts).toContain('setupModifiers');
		expect(conflicts.every((c) => c.ids[0] === 'sushi-buffet' && c.ids[1] === 'whale-buffet')).toBe(
			true
		);
		expect(setup.setupModifiers).toEqual(sushi.setup.setupModifiers);
		expect(setup.assignment).toEqual(sushi.setup.assignment);
	});

	it('plays the parts only the later mode sets', () => {
		const { setup } = combineRules(sushi, [whale]);
		// Whale Buffet's bans join Sushi Buffet's game; Sushi Buffet bans nothing.
		expect(setup.restricted?.banned).toEqual(whale.setup.restricted?.banned);
	});

	it('stacks a mode on Standard with no conflicts, as if it were picked alone', () => {
		const { setup, conflicts } = combineRules(STANDARD, [whale]);
		expect(conflicts).toEqual([]);
		expect(setup.pool).toEqual(whale.setup.pool);
	});

	it('joins the game parts modes change, and warns when two change one part', () => {
		const block = werewolfMode('block', { day: { kind: 'block', votes: 'sequence' } });
		const quiet = werewolfMode('quiet', { host: { by: 'either' } });
		const trial = werewolfMode('trial', { day: { kind: 'majority', votes: 'together' } });
		const played = withRules(block, [quiet, trial]);
		expect(played.game).toEqual({
			day: { kind: 'block', votes: 'sequence' },
			host: { by: 'either' }
		});
		expect(combineRules(block, [quiet, trial]).conflicts).toEqual([
			{ ids: ['block', 'trial'], part: 'game.day' }
		]);
	});

	it('lets a special rule sit between two modes', () => {
		const rule: SpecialRule = {
			kind: 'special-rule',
			format: SPECIAL_RULE_FORMAT,
			id: 'two-bluffs',
			name: 'Two bluffs',
			games: [{ id: 'botc', version: 1 }],
			sources: [],
			setup: { bluffs: { count: 2 } }
		};
		const { conflicts } = combineRules(STANDARD, [rule, sushi]);
		expect(conflicts).toEqual([{ ids: ['two-bluffs', 'sushi-buffet'], part: 'bluffs' }]);
	});
});

describe('what a file clashes with', () => {
	it('names each other pick it sets a part of differently, and the parts', () => {
		const found = clashes(STANDARD, whale, [sushi, STANDARD, whale]);
		expect(found.map((c) => c.with.id)).toEqual(['sushi-buffet']);
		expect(found[0].parts).toContain('setupModifiers');
		expect(found[0].listed).toBe(false);
	});

	it('names none when nothing overlaps', () => {
		const block = werewolfMode('block', { day: { kind: 'block', votes: 'sequence' } });
		expect(clashes(STANDARD, block, [sushi, whale])).toEqual([]);
	});
});
