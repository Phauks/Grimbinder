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
	winsAtAlive
} from './ports.ts';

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

	it('evil wins with two players alive; good wins another way', () => {
		expect(winsAtAlive(BOTC, 'evil')).toBe(2);
		expect(winsAtAlive(BOTC, 'good')).toBeUndefined();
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
