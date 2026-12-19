import { describe, expect, it } from 'vitest';
import { defaultAlignment, isSeatable, typeTone } from './character-type.ts';
import { BOTC } from './ruleset/botc.ts';
import { characterIcon } from './icons.ts';
import { findJinx, indexJinxes, jinxesAmong, jinxesFor } from './jinxes.ts';
import type { Character, Jinx } from './types.ts';

describe('defaultAlignment', () => {
	// https://wiki.bloodontheclocktower.com/Character_Types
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
			...BOTC,
			types: [
				...BOTC.types.filter((t) => t.role !== 'rule'),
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
		{ characters: ['spy', 'magician'], reason: 'A' },
		{ characters: ['spy', 'poppygrower'], reason: 'B' },
		{ characters: ['lunatic', 'mathematician'], reason: 'C' }
	];
	const index = indexJinxes(jinxes);

	it('finds a pair in either order', () => {
		expect(findJinx(index, 'spy', 'magician')?.reason).toBe('A');
		expect(findJinx(index, 'magician', 'spy')?.reason).toBe('A');
		expect(findJinx(index, 'spy', 'lunatic')).toBeUndefined();
	});

	it('lists jinxes by character and among a script', () => {
		expect(jinxesFor(index, 'spy').map((j) => j.reason)).toEqual(['A', 'B']);
		expect(jinxesFor(index, 'chef')).toEqual([]);
		expect(jinxesAmong(index, ['spy', 'magician', 'lunatic']).map((j) => j.reason)).toEqual(['A']);
	});
});

describe('characterIcon', () => {
	const base: Character = {
		id: 'x',
		name: 'X',
		type: 'townsfolk',
		edition: 'tb',
		ability: '',
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};

	it('names one icon per character, whatever its type', () => {
		expect(characterIcon({ ...base, id: 'chef' })).toBe('tb/chef.svg');
		expect(characterIcon({ ...base, id: 'thief', type: 'traveller' })).toBe('tb/thief.svg');
		expect(characterIcon({ ...base, id: 'angel', type: 'fabled', edition: 'fabled' })).toBe(
			'fabled/angel.svg'
		);
		expect(characterIcon({ ...base, edition: undefined })).toBeUndefined();
	});
});

describe('typeTone', () => {
	// https://wiki.bloodontheclocktower.com/Character_Types: the seated types' teams; Travellers,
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
