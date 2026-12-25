/**
 * The Blood on the Clocktower ruleset answers its ports with the base game's rules, paraphrased
 * from https://wiki.bloodontheclocktower.com/Rules_Explanation and the setup sheet
 * (https://wiki.bloodontheclocktower.com/Setup points to the sheet for the counts).
 */
import { describe, expect, it } from 'vitest';
import { BOTC } from './botc.ts';
import {
	dealtRange,
	playerRange,
	setupCounts,
	startingAlignment,
	typeWord,
	votesToBlock,
	alignmentWins,
	freeSetup,
	teamInfoFrom,
	teamLearnsItself,
	joinsBeyondTable,
	typeRole,
	shownGroups,
	shownTypeOf,
	finalAlive,
	isNightKillType
} from './ports.ts';
import { bundledGame } from './read.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { dealtTypes } from '#lib/core/rules/setup/distribution.ts';
import { rulesetOf } from './index.ts';
import { ULTIMATE_WEREWOLF } from './ultimate-werewolf.ts';
import { WEREWOLF, werewolfJson as werewolf } from '#lib/core/testing/games/index.ts';

describe('Blood on the Clocktower ruleset', () => {
	it('deals characters to 5 to 15 players by the setup sheet', () => {
		expect(dealtRange(BOTC)).toEqual({ min: 5, max: 15 });
		expect(setupCounts(BOTC, 7)).toEqual({ townsfolk: 5, outsider: 0, minion: 1, demon: 1 });
		expect(setupCounts(BOTC, 16)).toBeUndefined();
	});

	it('starts with 5 players, and more than 15 when the rest join as Travellers', () => {
		// Players past the setup sheet's 15 join as Travellers
		// (https://wiki.bloodontheclocktower.com/Travellers); New game goes up to 20.
		expect(playerRange(BOTC, 20)).toEqual({ min: 5, max: 20 });
		// Werewolf has no Travellers, so it starts within its own table.
		expect(playerRange(WEREWOLF, 20)).toEqual({ min: 6, max: 15 });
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
			{ alignment: 'good', eliminated: ['demon'] },
			{ alignment: 'evil', eliminated: [], aliveAtMost: 2 }
		]);
		expect(teamLearnsItself(BOTC)).toBe(true);
	});

	it('its final round has 3 alive, the last before evil wins at two', () => {
		expect(finalAlive(BOTC)).toBe(3);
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
			{ alignment: 'good', eliminated: ['werewolf'] },
			{ alignment: 'evil', eliminated: [], matchesOthers: true }
		]);
		expect(finalAlive(WEREWOLF)).toBeUndefined();
	});

	it('names its own types, and marks the Werewolves as the night killers', () => {
		expect(typeWord(WEREWOLF, 'werewolf')).toEqual({ one: 'Werewolf', many: 'Werewolves' });
		expect(isNightKillType(WEREWOLF, 'werewolf')).toBe(true);
		expect(isNightKillType(WEREWOLF, 'villager')).toBe(false);
		expect(isNightKillType(WEREWOLF, 'demon')).toBe(false);
		expect(isNightKillType(BOTC, 'demon')).toBe(true);
		expect(startingAlignment(WEREWOLF, 'werewolf')).toBe('evil');
	});
});

describe('rulesetOf', () => {
	it('is the game a script names, else Blood on the Clocktower', () => {
		expect(rulesetOf({ meta: { ruleset: 'ultimate-werewolf' } }).id).toBe('ultimate-werewolf');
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
		expect(shownTypeOf(ULTIMATE_WEREWOLF, 'werewolf-team')).toBe('werewolf');
		expect(shownTypeOf(ULTIMATE_WEREWOLF, 'werewolf')).toBe('werewolf');
		expect(shownGroups(ULTIMATE_WEREWOLF)).toEqual([
			{ type: 'villager', members: ['villager'] },
			{ type: 'werewolf', members: ['werewolf-team', 'werewolf'] },
			{ type: 'vampire', members: ['vampire'] },
			{ type: 'other-team', members: ['other-team'] }
		]);
	});

	it('keeps every Blood on the Clocktower type its own group', () => {
		expect(shownGroups(BOTC).every((g) => g.members.length === 1 && g.members[0] === g.type)).toBe(
			true
		);
	});
});

/**
 * A game that sets only what it must (its words, types and teams) plays the parts it leaves out
 * as nothing, not as Blood on the Clocktower (Trevor, 2026-12-18).
 */
describe('a game with every optional part left out', () => {
	const bare = bundledGame({
		id: 'bare',
		name: 'Bare',
		version: 1,
		source: 'test',
		terms: werewolf.terms,
		types: werewolf.types,
		alignments: werewolf.alignments
	});

	it('has no setup sheet: the host picks every count, for 1 to 20 players', () => {
		expect(freeSetup(bare)).toBe(true);
		expect(dealtRange(bare)).toEqual({ min: 1, max: 20 });
		expect(setupCounts(bare, 8)).toBeUndefined();
		expect(dealtTypes(bare)).toEqual(['villager', 'werewolf']);
		const analysis = analyseSetup({ players: 8, inPlay: [], ruleset: bare });
		expect(analysis.expected.werewolf).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
	});

	it('counts no day vote, and the dead do not vote', () => {
		expect(votesToBlock(bare, 8)).toBeUndefined();
		expect(bare.death.vote).toBe('none');
	});

	it('keeps a host-run night', () => {
		expect(bare.night).toEqual({ kind: 'host' });
	});
});

describe('when a team learns its own players', () => {
	it('is from 7 players in Blood on the Clocktower, the game file says', () => {
		// https://wiki.bloodontheclocktower.com/Teensyville: below 7 players the Minions and Demon
		// don't learn each other.
		expect(teamInfoFrom(BOTC)).toBe(7);
	});

	it('is at any number in a game whose file sets no threshold', () => {
		expect(teamInfoFrom(WEREWOLF)).toBe(0);
	});
});

describe('how each type comes into the game', () => {
	it('is the role its game file gives it, dealt when it gives none', () => {
		// https://wiki.bloodontheclocktower.com/Travellers: Travellers join beyond the table.
		expect(typeRole(BOTC, 'townsfolk')).toBe('dealt');
		expect(typeRole(BOTC, 'traveller')).toBe('joins');
		expect(typeRole(BOTC, 'fabled')).toBe('rule');
		expect(typeRole(WEREWOLF, 'traveller')).toBeUndefined();
	});

	it('lets players join beyond the table only in a game with a type that joins', () => {
		const dealtTravellers = {
			...BOTC,
			types: BOTC.types.map((t) => (t.id === 'traveller' ? { ...t, role: undefined } : t))
		};
		expect(joinsBeyondTable(BOTC)).toBe(true);
		expect(joinsBeyondTable(dealtTravellers)).toBe(false);
		expect(playerRange(dealtTravellers, 20).max).toBe(15);
	});
});
