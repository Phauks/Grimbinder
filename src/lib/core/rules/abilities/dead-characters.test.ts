import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import {
	newGame,
	plainGame,
	run,
	testCharacters,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { testGameData, testGameCharacters } from '#lib/core/testing/game-data.ts';
import { abilityState } from './ability.ts';
import {
	actsWhenDead,
	deadCharacters,
	keepsAbilityWhenDead,
	reminderOwnerDead
} from './dead-characters.ts';

const data = testGameData();

const game = (seats: [string, boolean][]) =>
	({
		seats: Object.fromEntries(
			seats.map(([characterId, dead], i) => [`s${i}`, { characterId, dead, reminders: [] }])
		)
	}) as unknown as Game;

describe('actsWhenDead', () => {
	it('is true for abilities that act on or after their death', () => {
		// The Heartbreaker's drunkenness starts when they die
		// (Heartbreaker); the Dentist's swap happens on the
		// day or night they died; the Duellist
		// chooses once they learn they died;
		// the Revenant only seems dead.
		for (const id of ['heartbreaker', 'dentist', 'duellist', 'revenant', 'quack'])
			expect(actsWhenDead(plainGame(), id, testGameCharacters())).toBe(true);
	});

	it('is false for abilities that end when their player dies', () => {
		// A dead Apothecary poisons no one; a
		// dead Deputy protects no one.
		for (const id of ['apothecary', 'deputy', 'barkeep', 'outlaw'])
			expect(actsWhenDead(plainGame(), id, testGameCharacters())).toBe(false);
	});

	it('only lists characters whose ability speaks of their death or execution', () => {
		const abilities = new Map(data.characters.map((c) => [c.id, c.ability]));
		for (const id of [
			'sceptic',
			'ghostrider',
			'dentist',
			'homesteader',
			'tailor',
			'jinxedcoin',
			'bungler',
			'saloonowner',
			'duellist',
			'quack',
			'carpetbagger',
			'fogbank',
			'puzzlebox',
			'telegraphoperator',
			'loner',
			'retiredranger',
			'folkhero',
			'peepingtom',
			'heartbreaker',
			'revenant'
		]) {
			expect(actsWhenDead(plainGame(), id, testGameCharacters())).toBe(true);
			expect(abilities.get(id)).toMatch(/die|dead|kills you|you are executed/i);
		}
	});
});

describe('deadCharacters', () => {
	it('lists characters whose every player is dead, unless they act when dead', () => {
		expect(
			deadCharacters(
				game([
					['apothecary', true],
					['deputy', false],
					['heartbreaker', true],
					['outlaw', true],
					['outlaw', false]
				]),
				testCharacters
			)
		).toEqual(new Set(['apothecary']));
	});
});

describe('reminderOwnerDead', () => {
	// Trevor (2026-10-20): placing a reminder of a character that is already dead asks first.
	// A dead Apothecary poisons no one; the
	// Heartbreaker's Drunk goes down once she dies.
	const g = game([
		['apothecary', true],
		['heartbreaker', true],
		['outlaw', true],
		['outlaw', false]
	]);
	const [poisoner, , deadImp, liveImp] = Object.keys(g.seats);

	it("asks for a dead character's reminder, never one that acts when dead", () => {
		expect(reminderOwnerDead(g, { characterId: 'apothecary' }, testCharacters)).toBe(true);
		expect(reminderOwnerDead(g, { characterId: 'heartbreaker' }, testCharacters)).toBe(false);
		expect(reminderOwnerDead(g, { characterId: 'deputy' }, testCharacters)).toBe(false);
		expect(
			reminderOwnerDead(g, { characterId: 'apothecary', ownerSeatId: poisoner }, testCharacters)
		).toBe(true);
	});

	it("follows the copy's owner when two players share the character", () => {
		expect(reminderOwnerDead(g, { characterId: 'outlaw' }, testCharacters)).toBe(false);
		expect(
			reminderOwnerDead(g, { characterId: 'outlaw', ownerSeatId: deadImp }, testCharacters)
		).toBe(true);
		expect(
			reminderOwnerDead(g, { characterId: 'outlaw', ownerSeatId: liveImp }, testCharacters)
		).toBe(false);
	});
});

describe('keepsAbilityWhenDead', () => {
	// Bone Rancher : a Minion the Bone Rancher kills keeps
	// their ability (its Has Ability token marks them); other players it kills are just dead.
	const cast: [string, boolean, string[]][] = [
		['apothecary', true, ['Dead', 'Has Ability']],
		['apothecary', true, ['Dead']],
		['deputy', true, ['Has Ability']],
		['blacklace', false, ['Has Ability']],
		['bonerancher', false, []]
	];
	const { session, ctx, seats } = newGame(cast.length);
	const g = run(
		session,
		ctx,
		...cast.flatMap(([characterId, dead, labels], i): Command[] => [
			{ type: 'AssignCharacter', seatId: seats[i], characterId },
			...(dead ? [{ type: 'SetDead', seatId: seats[i], dead } as const] : []),
			...labels.map((label): Command => ({
				type: 'AddReminder',
				seatId: seats[i],
				reminder: { characterId: 'bonerancher', label }
			}))
		])
	).game;
	const [kept, killed, monk, alive] = seats;

	it('is true only for a dead Minion with the Has Ability token', () => {
		expect(keepsAbilityWhenDead(g, kept, characters)).toBe(true);
		expect(keepsAbilityWhenDead(g, killed, characters)).toBe(false);
		expect(keepsAbilityWhenDead(g, monk, characters)).toBe(false);
		expect(keepsAbilityWhenDead(g, alive, characters)).toBe(false);
	});

	it('keeps the ability working, its reminders off the dead list and unasked', () => {
		expect(abilityState(g, kept, characters)).toMatchObject({ works: true, dead: false });
		expect(abilityState(g, killed, characters)).toMatchObject({ works: false, dead: true });
		expect(deadCharacters(g, characters).has('apothecary')).toBe(false);
		expect(reminderOwnerDead(g, { characterId: 'apothecary', ownerSeatId: kept }, characters)).toBe(
			false
		);
		expect(
			reminderOwnerDead(g, { characterId: 'apothecary', ownerSeatId: killed }, characters)
		).toBe(true);
		expect(deadCharacters(g, characters).has('deputy')).toBe(true);
	});
});
