/**
 * Setup modifier table and the [bracket] reader for homebrew.
 * Abilities (brackets change setup only)
 */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import type { Character } from '#lib/core/data/types.ts';
import { bracketText, modifierFromText, setupModifierFor } from './setup-modifiers.ts';

const data = testGameData();
const CURATED_SETUP_IDS = [...testGameRules()].flatMap(([id, r]) => (r.setupModifier ? [id] : []));
const byName = (name: string) =>
	data.characters.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())?.id;

const homebrew = (ability: string): Character => ({
	id: 'hb',
	name: 'Homebrew',
	type: 'minion',
	ability,
	setup: true,
	reminders: [],
	remindersGlobal: [],
	special: []
});

describe('curated table', () => {
	it('covers every official character with setup: true', () => {
		const missing = data.characters
			.filter((c) => c.setup && !CURATED_SETUP_IDS.includes(c.id))
			.map((c) => c.id);
		expect(missing).toEqual([]);
	});

	it('only lists characters of the game', () => {
		expect(CURATED_SETUP_IDS.filter((id) => !data.byId.has(id))).toEqual([]);
	});

	// The game's own texts have no brackets; a custom character's may.
	it.each([
		['railroadtycoon', '[+2 Outcasts]'],
		['bonerancher', '[-1 Outcast]']
	])('agrees with the bracket reader on what %s says in brackets', (id, text) => {
		const character = data.byId.get(id)!;
		const fromText = modifierFromText({ ...character, ability: text }, byName)!;
		expect(fromText.ops).toEqual(setupModifierFor(character)!.ops);
		expect(fromText.notes).toEqual([]);
	});
});

describe('custom characters', () => {
	// A homebrew Minion that adds Outsiders, as the Railroad Tycoon does
	// (Railroad Tycoon), with no bracket in its text.
	it('change setup through their rules block', () => {
		const warden: Character = {
			...homebrew('There are extra Outsiders in play.'),
			rules: {
				setupModifier: {
					summary: '+1 Outsider',
					ops: [{ kind: 'delta', type: 'outsider', values: [1] }],
					notes: ['Swap a Townsfolk for an Outsider.']
				}
			}
		};
		expect(setupModifierFor(warden)).toMatchObject({
			summary: '+1 Outsider',
			ops: [{ kind: 'delta', type: 'outsider', values: [1] }],
			notes: ['Swap a Townsfolk for an Outsider.'],
			source: 'table'
		});
	});
});

describe('bracket reader', () => {
	it('finds bracketed text', () => {
		expect(bracketText('Each night*, choose a player: they die. [+1 Outsider]')).toBe(
			'+1 Outsider'
		);
		expect(bracketText('No brackets.')).toBeUndefined();
	});

	it('reads deltas, "or", "to", unknown amounts, "No …" and "+the …"', () => {
		expect(modifierFromText(homebrew('x [+2 Outsiders]'))!.ops).toEqual([
			{ kind: 'delta', type: 'outsider', values: [2] }
		]);
		expect(modifierFromText(homebrew('x [-1 or +1 Outsider]'))!.ops[0]).toMatchObject({
			values: [-1, 1]
		});
		expect(modifierFromText(homebrew('x [-0 or -1 Outsider]'))!.ops[0]).toMatchObject({
			values: [0, -1]
		});
		expect(modifierFromText(homebrew('x [+0 to +2 Townsfolk]'))!.ops[0]).toMatchObject({
			type: 'townsfolk',
			values: [0, 1, 2]
		});
		expect(modifierFromText(homebrew('x [−1 Minion]'))!.ops[0]).toMatchObject({
			type: 'minion',
			values: [-1]
		});
		expect(modifierFromText(homebrew('x [-? to +? Outsiders]'))!.ops).toEqual([
			{ kind: 'any', type: 'outsider' }
		]);
		expect(modifierFromText(homebrew('x [No Demon]'))!.ops).toEqual([
			{ kind: 'set', type: 'demon', values: [0] }
		]);
		expect(modifierFromText(homebrew('x [+the Cattle Baron]'), byName)!.requires).toBe(
			'cattlebaron'
		);
	});

	it('asks the Storyteller to check text it cannot read', () => {
		const modifier = modifierFromText(homebrew('x [Everyone sits on the floor]'))!;
		expect(modifier).toMatchObject({ source: 'ability-text', ops: [] });
		expect(modifier.notes[0]).toContain('Everyone sits on the floor');
	});

	it('reads a homebrew copy of an official id from its own text', () => {
		const railroadtycoon = {
			...data.byId.get('railroadtycoon')!,
			rules: undefined,
			ability: 'x [+1 Outsider]'
		};
		expect(setupModifierFor(railroadtycoon)).toMatchObject({
			source: 'ability-text',
			ops: [{ values: [1] }]
		});
	});

	// House Brew: the script's own rules, which may
	// carry a setup bracket (Binary Supernovae's extra Demon).
	it("applies a bracket in the House Brew's script rules and keeps its table note", () => {
		const official = data.byId.get('housebrew')!;
		const bootlegger = { ...official, ability: 'Rainmaker only removes 1 Demon. [+1 Demon]' };
		const modifier = setupModifierFor(bootlegger, byName);
		expect(modifier?.ops).toEqual([{ kind: 'delta', type: 'demon', values: [1] }]);
		expect(modifier?.notes).toEqual(
			expect.arrayContaining([...(setupModifierFor(official)?.notes ?? [])])
		);
	});

	it('leaves a House Brew without a bracket to the table', () => {
		const official = data.byId.get('housebrew')!;
		expect(setupModifierFor(official)).toMatchObject({ source: 'table' });
	});
});
