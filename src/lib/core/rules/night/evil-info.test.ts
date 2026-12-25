/** The Demon's info and a Pretender's fake world (evil-info.ts, decide/bluffs-bag.ts). */
import { describe, expect, it } from 'vitest';
import {
	gameData,
	newGame,
	refused,
	run,
	testContext,
	warned
} from '#lib/core/model/fixtures.test-support.ts';
import { characterLookup } from '#lib/core/model/index.ts';
import type { Script } from '#lib/core/data/index.ts';
import { believedDemon, chosenLikeDemon, demonInfo, fakeEvilInfoOf } from './evil-info.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay', 'Gus', 'Hal'];
const script: Script = {
	meta: { name: 'Pretender test' },
	entries: [
		'cardcounter',
		'deputy',
		'saloonowner',
		'illusionist',
		'fogbank',
		'pretender',
		'apothecary',
		'outlaw',
		'patientone'
	].map((id) => ({ kind: 'official', id }))
};
const characters = characterLookup(gameData, script);

/** Ana the Pretender, Ben the Outlaw, Cat the Apothecary. */
function lunaticGame() {
	const ctx = testContext({ characters });
	const { session, seats } = newGame(names, { ctx, script });
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'pretender' },
		{ type: 'AssignCharacter', seatId: seats[1], characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: seats[2], characterId: 'apothecary' }
	);
	return { s, ctx, seats };
}

describe('a Pretender’s fake world', () => {
	// Pretender: the Pretender is pointed at any players as
	// Minions; the Storyteller may tell them another player is the Pretender.
	it('keeps fake Minions and a decoy Pretender with their picks', () => {
		const { s, ctx, seats } = lunaticGame();
		const set = run(s, ctx, {
			type: 'SetFakeEvilInfo',
			seatId: seats[0],
			info: { minions: [seats[3], seats[3], seats[0]], decoy: seats[6], decoyChose: [seats[5]] }
		});
		// Repeats and the Pretender themselves are dropped.
		expect(set.game.fakeEvilInfo[seats[0]]).toEqual({
			minions: [seats[3]],
			decoy: seats[6],
			decoyChose: [seats[5]]
		});
		expect(
			warned(set, ctx, {
				type: 'SetFakeEvilInfo',
				seatId: seats[0],
				info: { minions: [seats[3]], decoy: seats[6], decoyChose: [seats[5]] }
			})
		).toEqual(['no-change']);
		const cleared = run(set, ctx, {
			type: 'SetFakeEvilInfo',
			seatId: seats[0],
			info: { minions: [] }
		});
		expect(cleared.game.fakeEvilInfo[seats[0]]).toBeUndefined();
	});

	it('refuses the Pretender as their own decoy and warns for a player who is not one', () => {
		const { s, ctx, seats } = lunaticGame();
		expect(
			refused(s, ctx, {
				type: 'SetFakeEvilInfo',
				seatId: seats[0],
				info: { minions: [], decoy: seats[0] }
			})
		).toBe('same-seat');
		expect(
			warned(s, ctx, { type: 'SetFakeEvilInfo', seatId: seats[1], info: { minions: [seats[2]] } })
		).toEqual(['not-a-believer']);
	});

	it('forgets seats that have left the game', () => {
		const { s, ctx, seats } = lunaticGame();
		const set = run(s, ctx, {
			type: 'SetFakeEvilInfo',
			seatId: seats[0],
			info: { minions: [seats[3], seats[7]], decoy: seats[7] }
		});
		const game = { ...set.game, seating: set.game.seating.filter((id) => id !== seats[7]) };
		expect(fakeEvilInfoOf(game, seats[0])).toEqual({ minions: [seats[3]] });
	});

	// Pretender: the Pretender may be shown any Demon.
	it('believes the Demon in play unless shown another', () => {
		const { s, seats } = lunaticGame();
		expect(believedDemon(s.game, seats[0], characters)).toBe('outlaw');
		const tile = {
			tileId: 't1',
			grimoire: 'pretender',
			shows: 'patientone',
			reminders: [],
			drawnBySeat: seats[0],
			confirmed: true
		};
		const game = { ...s.game, bag: { tiles: { t1: tile }, order: [], includeTravellers: false } };
		expect(believedDemon(game, seats[0], characters)).toBe('patientone');
	});

	// The Demon knows who the Pretender chooses.
	it('lists whom the Pretender chose', () => {
		const { s, ctx, seats } = lunaticGame();
		const marked = run(s, ctx, {
			type: 'AddReminder',
			seatId: seats[5],
			reminder: { characterId: 'pretender', label: 'Chosen' }
		});
		expect(chosenLikeDemon(marked.game, seats[0], characters)).toEqual([seats[5]]);
		expect(chosenLikeDemon(marked.game, seats[1], characters)).toEqual([]);
	});
});

describe('Demon info', () => {
	// Illusionist: the Demon thinks the Illusionist is a
	// Minion, and Minions think the Illusionist is a Demon.
	it('shows the Illusionist to each side as the other', () => {
		const { s, ctx, seats } = lunaticGame();
		const g = run(s, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'illusionist'
		});
		expect(demonInfo(g.game, characters)).toEqual({
			shownAsMinions: [seats[4]],
			shownAsDemon: [seats[4]]
		});
	});

	// Fog Bank: while it lives, the Demon and
	// Minions don't learn each other.
	it('hides the Minions while a Fog Bank lives', () => {
		const { s, ctx, seats } = lunaticGame();
		const g = run(s, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'fogbank'
		});
		expect(demonInfo(g.game, characters).hiddenBy).toBe('fogbank');
		const dead = run(g, ctx, { type: 'SetDead', seatId: seats[4], dead: true });
		expect(demonInfo(dead.game, characters).hiddenBy).toBeUndefined();
	});
});
