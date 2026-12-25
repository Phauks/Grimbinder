/** Commands: bluff sets (decide/bluffs-bag.ts). */
import { describe, expect, it } from 'vitest';
import { loadScript, toScript } from '#lib/core/data/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import {
	gameData,
	newGame,
	refused,
	run,
	testContext,
	warned
} from '#lib/core/model/fixtures.test-support.ts';
import { classicScript, WEREWOLF_FILE } from '#lib/core/testing/games/index.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve'];

describe('bluffs', () => {
	it('sets, replaces and removes bluff sets', () => {
		const { session, ctx } = newGame(names);
		const s = run(
			session,
			ctx,
			{ type: 'SetBluffs', set: 0, characterIds: ['cardcounter', 'pianoplayer', 'deputy'] },
			{ type: 'SetBluffs', set: 1, characterIds: ['saloonowner'] },
			{ type: 'SetBluffs', set: 0, characterIds: ['folkhero', 'pianoplayer', 'deputy'] }
		);
		expect(s.game.bluffs).toEqual([['folkhero', 'pianoplayer', 'deputy'], ['saloonowner']]);
		expect(refused(s, ctx, { type: 'SetBluffs', set: 3, characterIds: [] })).toBe(
			'invalid-bluff-set'
		);
		const removed = run(s, ctx, { type: 'RemoveBluffSet', set: 0 });
		expect(removed.game.bluffs).toEqual([['saloonowner']]);
		expect(refused(removed, ctx, { type: 'RemoveBluffSet', set: 1 })).toBe('invalid-bluff-set');
	});

	it("names sets after the Demon's, and names move with their sets", () => {
		const { session, ctx } = newGame(names);
		const s = run(
			session,
			ctx,
			{ type: 'SetBluffs', set: 0, characterIds: ['cardcounter'] },
			{ type: 'SetBluffs', set: 1, characterIds: ['saloonowner'] },
			{ type: 'SetBluffs', set: 2, characterIds: ['deputy'] },
			{ type: 'RenameBluffSet', set: 2, name: '  The Posse  ' }
		);
		expect(s.game.bluffNames).toEqual(['', '', 'The Posse']);
		// The Demon's set keeps its name; a set that doesn't exist can't be named.
		expect(refused(s, ctx, { type: 'RenameBluffSet', set: 0, name: 'x' })).toBe(
			'invalid-bluff-set'
		);
		expect(refused(s, ctx, { type: 'RenameBluffSet', set: 3, name: 'x' })).toBe(
			'invalid-bluff-set'
		);
		expect(warned(s, ctx, { type: 'RenameBluffSet', set: 2, name: 'The Posse' })).toEqual([
			'no-change'
		]);
		const moved = run(s, ctx, { type: 'RemoveBluffSet', set: 1 });
		expect(moved.game.bluffNames).toEqual(['', 'The Posse']);
		const cleared = run(moved, ctx, { type: 'RenameBluffSet', set: 1, name: '' });
		expect(cleared.game.bluffNames).toEqual(['', '']);
	});

	it('warns about bluffs in play, evil, repeated, off the script or too many', () => {
		const { session, ctx, seats } = newGame(names);
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'cardcounter'
		});
		expect(
			warned(s, ctx, {
				type: 'SetBluffs',
				set: 0,
				characterIds: ['cardcounter', 'railroadtycoon', 'deputy', 'deputy', 'surveyor']
			})
		).toEqual([
			'too-many-bluffs',
			'bluff-in-play',
			'bluff-not-good',
			'bluff-duplicate',
			'not-on-script'
		]);
		expect(refused(s, ctx, { type: 'SetBluffs', set: 0, characterIds: ['nope'] })).toBe(
			'unknown-character'
		);
	});

	// Drunk: the Drunk's Townsfolk is not in play.
	it('counts true characters as in play, not a Drunk’s token', () => {
		const { session, ctx, seats } = newGame(names);
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{
				type: 'AddReminder',
				seatId: seats[0],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}
		);
		expect(warned(s, ctx, { type: 'SetBluffs', set: 0, characterIds: ['cardcounter'] })).toEqual(
			[]
		);
	});

	// Trevor, 2026-10-16: set 1 is the Pretender's bluffs and may hold characters in play.
	it('lets the Pretender’s bluffs hold characters in play', () => {
		const { session, ctx, seats } = newGame(names);
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'pretender' },
			{ type: 'SetBluffs', set: 0, characterIds: ['pianoplayer'] }
		);
		expect(warned(s, ctx, { type: 'SetBluffs', set: 1, characterIds: ['cardcounter'] })).toEqual(
			[]
		);
		expect(warned(s, ctx, { type: 'SetBluffs', set: 0, characterIds: ['cardcounter'] })).toEqual([
			'bluff-in-play'
		]);
	});
});

/** Werewolf deals Villagers and Werewolves, none of them Clocktower's types. */
describe('bluffs in a game with its own types', () => {
	const loaded = loadScript(classicScript(WEREWOLF_FILE), gameData).script!;
	const script = toScript(loaded);
	const own = testContext({ characters: characterLookup(gameData, script) });
	const { session, ctx } = newGame(names, { script, ctx: own });
	const set = (...characterIds: string[]) =>
		warned(session, ctx, { type: 'SetBluffs', set: 0, characterIds });

	it("takes the village's characters and warns about the killers'", () => {
		expect(set('seer', 'villager')).toEqual([]);
		expect(set('werewolf')).toEqual(['bluff-not-good']);
	});
});
