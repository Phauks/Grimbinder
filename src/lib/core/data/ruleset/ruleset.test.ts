/**
 * The Blood on the Clocktower ruleset answers its ports with the base game's rules, paraphrased
 * from https://wiki.bloodontheclocktower.com/Rules_Explanation and the setup sheet
 * (https://wiki.bloodontheclocktower.com/Setup points to the sheet for the counts).
 */
import { describe, expect, it } from 'vitest';
import { BOTC } from './botc.ts';
import {
	dealtRange,
	setupCounts,
	startingAlignment,
	typeWord,
	votesToBlock,
	alignmentWins,
	teamLearnsItself,
	shownGroups,
	shownTypeOf
} from './ports.ts';
import { rulesetOf } from './index.ts';
import { WEREWOLF } from './werewolf.ts';
import { ULTIMATE_WEREWOLF } from './ultimate-werewolf.ts';

describe('Blood on the Clocktower ruleset', () => {
	it('deals characters to 5 to 15 players by the setup sheet', () => {
		expect(dealtRange(BOTC)).toEqual({ min: 5, max: 15 });
		expect(setupCounts(BOTC, 7)).toEqual({ townsfolk: 5, outsider: 0, minion: 1, demon: 1 });
		expect(setupCounts(BOTC, 16)).toBeUndefined();
	});

	it('every table size deals one Demon and as many characters as players', () => {
		for (let players = 5; players <= 15; players++) {
			const counts = setupCounts(BOTC, players) ?? {};
			expect(counts.demon).toBe(1);
			expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(players);
		}
	});

	it('half the living, rounded up, puts the first nominee on the block', () => {
		expect(votesToBlock(BOTC, 8)).toBe(4);
		expect(votesToBlock(BOTC, 7)).toBe(4);
	});

	it('good wins when the Demons are dead, evil with two alive, and evil learns itself', () => {
		expect(alignmentWins(BOTC)).toEqual([
			{ alignment: 'good', eliminated: 'demon' },
			{ alignment: 'evil', aliveAtMost: 2 }
		]);
		expect(teamLearnsItself(BOTC)).toBe(true);
	});

	// https://wiki.bloodontheclocktower.com/Character_Types: Townsfolk and Outsiders start good,
	// Minions and Demons start evil, and a Traveller's alignment is the Storyteller's choice.
	it('each character type starts good or evil, and Travellers start with neither', () => {
		expect(startingAlignment(BOTC, 'townsfolk')).toBe('good');
		expect(startingAlignment(BOTC, 'outsider')).toBe('good');
		expect(startingAlignment(BOTC, 'minion')).toBe('evil');
		expect(startingAlignment(BOTC, 'demon')).toBe('evil');
		expect(startingAlignment(BOTC, 'traveller')).toBeUndefined();
	});

	it('names each type in one and many', () => {
		expect(typeWord(BOTC, 'outsider')).toEqual({ one: 'Outsider', many: 'Outsiders' });
		expect(typeWord(BOTC, 'unknown')).toEqual({ one: 'unknown', many: 'unknown' });
	});
});

describe('Werewolf ruleset', () => {
	// https://www.eblong.com/zarf/werewolf.html: a lynch needs a majority of the players, and the
	// werewolves win once they are as many as the villagers.
	it('a lynch needs more than half of the living', () => {
		expect(votesToBlock(WEREWOLF, 7)).toBe(4);
		expect(votesToBlock(WEREWOLF, 6)).toBe(4);
	});

	it('the Werewolves win by matching the Villagers, not at two alive', () => {
		expect(alignmentWins(WEREWOLF)).toEqual([
			{ alignment: 'good', eliminated: 'demon' },
			{ alignment: 'evil', matchesOthers: true }
		]);
	});

	it('names its own types', () => {
		expect(typeWord(WEREWOLF, 'demon')).toEqual({ one: 'Werewolf', many: 'Werewolves' });
		expect(startingAlignment(WEREWOLF, 'demon')).toBe('evil');
	});
});

describe('rulesetOf', () => {
	it('is the game a script names, else Blood on the Clocktower', () => {
		expect(rulesetOf({ meta: { ruleset: 'werewolf' } }).id).toBe('werewolf');
		expect(rulesetOf({ meta: {} }).id).toBe('botc');
		expect(rulesetOf({ meta: { ruleset: 'unknown' } }).id).toBe('botc');
		expect(rulesetOf(undefined).id).toBe('botc');
	});
});

describe('types shown together', () => {
	it("lists Ultimate Werewolf's Werewolf team with the Werewolves, as one group", () => {
		// Trevor, 2026-12-18: the Werewolves and the Werewolf team "are the same" team. The
		// rulebook (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook) still tells
		// them apart for the Seer and the Villagers' win, so only the grouping changes.
		expect(shownTypeOf(ULTIMATE_WEREWOLF, 'minion')).toBe('demon');
		expect(shownTypeOf(ULTIMATE_WEREWOLF, 'demon')).toBe('demon');
		expect(shownGroups(ULTIMATE_WEREWOLF)).toEqual([
			{ type: 'townsfolk', members: ['townsfolk'] },
			{ type: 'demon', members: ['minion', 'demon'] },
			{ type: 'outsider', members: ['outsider'] }
		]);
	});

	it('keeps every Blood on the Clocktower type its own group', () => {
		expect(shownGroups(BOTC).every((g) => g.members.length === 1 && g.members[0] === g.type)).toBe(
			true
		);
	});
});
