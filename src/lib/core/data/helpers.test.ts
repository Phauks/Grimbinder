import { describe, expect, it } from 'vitest';
import { defaultAlignment, isSeatable, teamTone, typeTone } from './character-type.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import { TEAM_COLOURS } from './ruleset/parts/alignments.ts';
import { findJinx, indexJinxes, jinxesAmong, jinxesFor } from './jinxes.ts';
import type { Jinx } from './types.ts';
import { BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

describe('defaultAlignment', () => {
	// Character Types
	it('follows the character type', () => {
		expect(defaultAlignment('townsfolk')).toBe('good');
		expect(defaultAlignment('outsider')).toBe('good');
		expect(defaultAlignment('minion')).toBe('evil');
		expect(defaultAlignment('demon')).toBe('evil');
	});

	it('leaves travellers to the Storyteller and Fabled/Loric without one', () => {
		expect(defaultAlignment('traveller')).toBeUndefined();
		expect(defaultAlignment('fabled')).toBeUndefined();
		expect(defaultAlignment('loric')).toBeUndefined();
	});

	it('never seats Fabled or Loric', () => {
		expect(isSeatable('traveller')).toBe(true);
		expect(isSeatable('fabled')).toBe(false);
		expect(isSeatable('loric')).toBe(false);
	});

	it("seats every type but the game's own rule types", () => {
		const omens = {
			...MAIN_GAME,
			types: [
				...MAIN_GAME.types.filter((t) => t.role !== 'rule'),
				{ id: 'omen', one: 'Omen', many: 'Omens', role: 'rule' as const }
			]
		};
		expect(isSeatable('omen', omens)).toBe(false);
		expect(isSeatable('fabled', omens)).toBe(true);
		expect(isSeatable('townsfolk', omens)).toBe(true);
	});
});

describe('jinx lookup', () => {
	const jinxes: Jinx[] = [
		{ characters: ['peepingtom', 'illusionist'], reason: 'A' },
		{ characters: ['peepingtom', 'fogbank'], reason: 'B' },
		{ characters: ['pretender', 'auditor'], reason: 'C' }
	];
	const index = indexJinxes(jinxes);

	it('finds a pair in either order', () => {
		expect(findJinx(index, 'peepingtom', 'illusionist')?.reason).toBe('A');
		expect(findJinx(index, 'illusionist', 'peepingtom')?.reason).toBe('A');
		expect(findJinx(index, 'peepingtom', 'pretender')).toBeUndefined();
	});

	it('lists jinxes by character and among a script', () => {
		expect(jinxesFor(index, 'peepingtom').map((j) => j.reason)).toEqual(['A', 'B']);
		expect(jinxesFor(index, 'cardcounter')).toEqual([]);
		expect(
			jinxesAmong(index, ['peepingtom', 'illusionist', 'pretender']).map((j) => j.reason)
		).toEqual(['A']);
	});
});

describe('typeTone', () => {
	// Character Types: the seated types' teams; Travellers,
	// Fabled and Loric have none, so they get their own colours (Trevor, 2026-10-18).
	it('colours each type', () => {
		expect(typeTone('townsfolk')).toBe('good');
		expect(typeTone('outsider')).toBe('good');
		expect(typeTone('minion')).toBe('evil');
		expect(typeTone('demon')).toBe('evil');
		expect(typeTone('traveller')).toBe('traveller');
		expect(typeTone('loric')).toBe('loric');
		expect(typeTone('fabled')).toBe('fabled');
	});
});

describe('teamTone', () => {
	// Trevor, 2026-12-22, option A: "The game picks each team's colour".
	const teams = (...alignments: { id: string; colour?: (typeof TEAM_COLOURS)[number] }[]) => ({
		alignments
	});
	it('wears the colour its game gives it', () => {
		expect(teamTone('vampires', BAR_THE_DOORS)).toBe('team-purple');
		expect(typeTone('vampire', BAR_THE_DOORS)).toBe('team-purple');
		expect(teamTone('good', teams({ id: 'good', colour: 'teal' }))).toBe('team-teal');
		expect(teamTone('town', teams({ id: 'town', colour: 'blue' }))).toBe('good');
	});
	it('is blue for good, red for evil and none for any other team left without one', () => {
		expect(teamTone('good', BAR_THE_DOORS)).toBe('good');
		expect(teamTone('evil', BAR_THE_DOORS)).toBe('evil');
		expect(teamTone('town', teams({ id: 'town' }))).toBeUndefined();
		expect(teamTone(undefined, BAR_THE_DOORS)).toBeUndefined();
	});
	it('has a tone for every colour a file may name', () => {
		const tones = TEAM_COLOURS.map((colour) => teamTone('a', teams({ id: 'a', colour })));
		expect(new Set(tones).size).toBe(TEAM_COLOURS.length);
	});
});
