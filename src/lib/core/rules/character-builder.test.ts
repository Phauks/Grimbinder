/**
 * Character builder output: TPI's script character object (script-schema.json in
 * ThePandemoniumInstitute/botc-release), read back by the same loader as any script.
 */
import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/script.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	blocksSaving,
	characterEntry,
	characterIdFor,
	characterProblems,
	emptyCharacterFields,
	fieldsFromEntry,
	nightPlaceOf,
	changesSetup,
	previewCharacter,
	withAbility,
	withNightPlace,
	withSetupSwitch,
	type CharacterFields
} from './character-builder.ts';

const data = testGameData();

function fields(over: Partial<CharacterFields> = {}): CharacterFields {
	return {
		...emptyCharacterFields(),
		name: 'Street Sweeper',
		ability: 'Each night, learn 1.',
		...over
	};
}

describe('characterIdFor', () => {
	it('keeps lower-case letters and digits only', () => {
		expect(characterIdFor('Street Sweeper')).toBe('streetsweeper');
		expect(characterIdFor("Wanted Poster's 2nd Café")).toBe('wantedposters2ndcafe');
	});
});

describe('characterEntry', () => {
	it('leaves empty fields out', () => {
		expect(characterEntry(fields())).toEqual({
			id: 'streetsweeper',
			name: 'Street Sweeper',
			team: 'townsfolk',
			ability: 'Each night, learn 1.'
		});
	});

	it('writes night text with its position, and drops blank reminders', () => {
		const entry = characterEntry(
			fields({
				reminders: ['Lit', ' ', 'Lit'],
				firstNightReminder: 'Show a finger.',
				firstNight: 40
			})
		);
		expect(entry).toMatchObject({
			reminders: ['Lit', 'Lit'],
			firstNight: 40,
			firstNightReminder: 'Show a finger.'
		});
		expect(entry).not.toHaveProperty('otherNight');
	});

	it('marks setup from [bracketed] text unless set by hand', () => {
		expect(characterEntry(fields({ ability: 'You know things. [+1 Outsider]' })).setup).toBe(true);
		expect(
			characterEntry(fields({ ability: 'You know things. [+1 Outsider]', setup: false }))
		).not.toHaveProperty('setup');
	});

	it('keeps Changes setup set by hand only while it differs from the ability', () => {
		const bracketed = fields({ ability: 'You know things. [+1 Outsider]' });
		const off = withSetupSwitch(bracketed, false);
		expect(off.setup).toBe(false);
		expect(changesSetup(off)).toBe(false);
		// Switched back to what the ability says: it follows the ability again.
		expect(withSetupSwitch(off, true)).not.toHaveProperty('setup');
		expect(withSetupSwitch(fields(), true).setup).toBe(true);
	});

	it('follows the ability again once its setup bracket changes', () => {
		const off = withSetupSwitch(fields(), false);
		expect(off).not.toHaveProperty('setup');
		const on = withSetupSwitch(fields(), true);
		// Typing that keeps the ability without a bracket keeps the switch.
		expect(withAbility(on, 'Each night, learn 2.').setup).toBe(true);
		const added = withAbility(on, 'Each night, learn 1. [+1 Outsider]');
		expect(added).not.toHaveProperty('setup');
		expect(changesSetup(added)).toBe(true);
		const switchedOff = withSetupSwitch(added, false);
		// Adding a setup change turns it back on.
		const more = withAbility(switchedOff, 'Each night, learn 1. [+1 Outsider. No Demon]');
		expect(changesSetup(more)).toBe(true);
		// Typing outside the bracket keeps the switch as set.
		expect(withAbility(switchedOff, 'Each day, learn 1. [+1 Outsider]').setup).toBe(false);
		const removed = withAbility(switchedOff, 'Each night, learn 1.');
		expect(changesSetup(removed)).toBe(false);
		expect(removed).not.toHaveProperty('setup');
	});

	// Trevor, 2026-12-23: "could be any number, or fractional (half rounded up)".
	it('says in its rules how many players the ability chooses', () => {
		const half = 'Each night, choose half the alive players (rounded up): they are drunk.';
		const chose = withAbility(fields({ reminders: ['Lit', 'Drunk'] }), half);
		expect(chose.rules).toEqual({ chooses: { who: 'alive', count: 'half' } });
		// A reminder picked for it on the Rules tab stays when the number changes.
		const picked = {
			...chose,
			rules: { chooses: { who: 'alive', count: 'half', token: 'Drunk' }, actsTwice: true }
		};
		expect(withAbility(picked, half.replace('impostor', 'poisoned')).rules).toEqual(picked.rules);
		const three = withAbility(picked, 'Each night, choose 3 players: they are drunk.');
		expect(three.rules).toEqual({
			chooses: { who: 'players', count: 3, token: 'Drunk' },
			actsTwice: true
		});
		expect(withAbility(three, 'Each night, learn 1.').rules).toEqual({ actsTwice: true });
		expect(withAbility(chose, 'Each night, choose a player.')).not.toHaveProperty('rules');
		expect(previewCharacter(chose).rules?.chooses).toEqual({ who: 'alive', count: 'half' });
	});

	it('loads as a homebrew character on a script', () => {
		const entry = characterEntry(fields({ reminders: ['Lit'], otherNightReminder: 'Wake.' }));
		const { script, ok } = loadScript([{ id: '_meta', name: 'Test' }, entry, 'outlaw'], data);
		expect(ok).toBe(true);
		const character = script!.characters.find((c) => c.id === 'streetsweeper');
		expect(character).toMatchObject({ name: 'Street Sweeper', reminders: ['Lit'] });
		expect(script!.homebrew).toContain('streetsweeper');
	});
});

describe('fieldsFromEntry', () => {
	it('round-trips', () => {
		const start = fields({
			team: 'minion',
			flavor: 'Hm.',
			image: 'https://example.com/a.png',
			remindersGlobal: ['Out'],
			otherNightReminder: 'Wake.',
			otherNight: 12,
			ability: 'Odd. [-1 Outsider]',
			setup: false
		});
		expect(characterEntry(fieldsFromEntry(characterEntry(start)))).toEqual(characterEntry(start));
	});
});

describe('characterProblems', () => {
	it('needs a name and an ability', () => {
		const problems = characterProblems(emptyCharacterFields(), data);
		expect(problems.map((p) => p.kind)).toEqual(['name-missing', 'ability-missing']);
		expect(blocksSaving(problems)).toBe(true);
	});

	it('warns, without blocking, when the id is an official character', () => {
		const problems = characterProblems(fields({ name: 'Card Counter' }), data);
		expect(problems).toEqual([{ kind: 'id-official', id: 'cardcounter' }]);
		expect(blocksSaving(problems)).toBe(false);
	});

	it('refuses setup text the app cannot apply, so a setup change does what it says', () => {
		const ability = (text: string) => fields({ ability: `Each night, learn a number. ${text}` });
		expect(characterProblems(ability('[+2 Outsiders]'), data)).toEqual([]);
		expect(characterProblems(ability('[+the Cattle Baron]'), data)).toEqual([]);
		const problems = characterProblems(ability('[+2 Outsiders. Some players swap]'), data);
		expect(problems).toEqual([{ kind: 'setup-unread', clause: 'Some players swap' }]);
		expect(blocksSaving(problems)).toBe(true);
	});

	it('rejects a name with no letters or digits for its id', () => {
		expect(characterProblems(fields({ name: '???' }), data)).toEqual([
			{ kind: 'id-invalid', id: '' }
		]);
	});
});

describe('previewCharacter', () => {
	it('shows night text and reminders as the app reads them', () => {
		const c = previewCharacter(fields({ reminders: ['Lit', ''], firstNightReminder: 'Wake.' }));
		expect(c).toMatchObject({ id: 'streetsweeper', reminders: ['Lit'] });
		expect(c).not.toHaveProperty('firstNight');
		expect(c.firstNightReminder).toBe('Wake.');
	});
	it('has an id before it has a name', () => {
		expect(previewCharacter(emptyCharacterFields()).id).toBe('custom');
	});
});

describe('night place (M59)', () => {
	const base: CharacterFields = { ...emptyCharacterFields(), name: 'Storm Warden', ability: 'x' };

	it('saves the stage and the step it follows in its rules, keeping the other rules', () => {
		const rules = withNightPlace(
			{ ...base, rules: { nightOrder: { first: { stage: 'learns' } } } },
			'other',
			{ stage: 'impairs', after: 'deputy' }
		);
		expect(rules).toEqual({
			nightOrder: { first: { stage: 'learns' }, other: { stage: 'impairs', after: 'deputy' } }
		});
		const fields = { ...base, rules };
		expect(nightPlaceOf(fields, 'other')).toEqual({ stage: 'impairs', after: 'deputy' });
		expect(nightPlaceOf(fields, 'first')).toEqual({ stage: 'learns' });
	});

	it('clears the rules when the last place goes', () => {
		const fields = { ...base, rules: { nightOrder: { first: { stage: 'learns' } } } };
		expect(withNightPlace(fields, 'first', undefined)).toBeUndefined();
	});

	it('writes its place into the script entry and loads it back', () => {
		const fields = {
			...base,
			otherNightReminder: 'Wake the Storm Warden.',
			rules: { nightOrder: { other: { stage: 'impairs', after: 'deputy' } } }
		};
		const entry = characterEntry(fields);
		expect(entry.rules).toEqual(fields.rules);
		expect(fieldsFromEntry(entry).rules).toEqual(fields.rules);
		expect(previewCharacter(fields).rules?.nightOrder?.other).toEqual({
			stage: 'impairs',
			after: 'deputy'
		});
	});
});
