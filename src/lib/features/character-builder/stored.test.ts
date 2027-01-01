import { describe, expect, it } from 'vitest';
import {
	emptyCharacterDraft,
	gameTypes,
	isEmptyCharacterDraft,
	parseCharacterDraft,
	withGameType
} from './draft.ts';
import { parseSavedCharacters } from './saved-characters.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

describe('parseCharacterDraft', () => {
	it('starts empty when missing, damaged or from a newer build', () => {
		const fresh = { ...emptyCharacterDraft().fields, name: expect.any(String) };
		expect(parseCharacterDraft(null).fields).toEqual(fresh);
		expect(parseCharacterDraft({ version: 99, fields: {} }).fields).toEqual(fresh);
	});

	it('starts a new character with a name of its own, still counted as empty', () => {
		const draft = emptyCharacterDraft();
		expect(draft.fields.name).not.toBe('');
		expect(isEmptyCharacterDraft(draft)).toBe(true);
		expect(isEmptyCharacterDraft({ ...draft, fields: { ...draft.fields, name: 'Lamp' } })).toBe(
			false
		);
	});

	it('keeps what it can read and drops the rest', () => {
		const draft = parseCharacterDraft({
			version: 1,
			editing: 'a',
			fields: { name: 'Lamp', team: 'No one', reminders: ['Lit', 3], firstNight: -1, setup: true }
		});
		expect(draft.editing).toBe('a');
		expect(draft.fields).toMatchObject({ name: 'Lamp', team: 'townsfolk', reminders: ['Lit'] });
		expect(draft.fields).not.toHaveProperty('firstNight');
		expect(draft.fields.setup).toBe(true);
	});

	it('keeps who made the character, its almanac and that the Helper wrote some of it', () => {
		const about = { almanac: { overview: 'Lit.' }, credit: { by: 'Sam' }, ai: true };
		const stored = JSON.parse(
			JSON.stringify({ version: 1, fields: { ...emptyCharacterDraft().fields, ...about } })
		);
		expect(parseCharacterDraft(stored).fields).toMatchObject(about);
	});
});

// Trevor, 2026-12-18: the Character builder chooses the game it is built for.
describe("a character's game", () => {
	it("offers the game's own types only", () => {
		expect(gameTypes(undefined)).toEqual([
			'townsfolk',
			'outsider',
			'minion',
			'demon',
			'traveller',
			'fabled',
			'loric'
		]);
		expect(gameTypes(BAR_THE_DOORS.id)).toContain('vampire');
	});

	it("keeps the type when the game has it, else takes the game's first", () => {
		const fields = emptyCharacterDraft().fields;
		expect(withGameType({ ...fields, team: 'werewolf' }, BAR_THE_DOORS.id).team).toBe('werewolf');
		expect(withGameType({ ...fields, team: 'minion' }, BAR_THE_DOORS.id).team).toBe('villager');
	});

	it('starts on the first game when nothing is stored', () => {
		expect(parseCharacterDraft(undefined).game).toBe(FIRST_GAME.id);
	});

	it('starts a new character for the game, and reads it back', () => {
		const draft = emptyCharacterDraft([], BAR_THE_DOORS.id);
		expect(draft.game).toBe(BAR_THE_DOORS.id);
		expect(parseCharacterDraft({ ...draft }).game).toBe(BAR_THE_DOORS.id);
		expect(parseCharacterDraft({ ...draft, game: 'chess' })).not.toHaveProperty('game');
	});
});

describe('parseSavedCharacters', () => {
	it('drops damaged entries and repeats', () => {
		const entry = { id: 'lamp', name: 'Lamp', team: 'minion', ability: 'Glow.' };
		const parsed = parseSavedCharacters({
			version: 1,
			characters: [
				{ savedId: 'a', entry, updatedAt: 5 },
				{ savedId: 'a', entry, updatedAt: 6 },
				{ savedId: 'b' },
				'junk'
			]
		});
		expect(parsed.characters).toEqual([{ savedId: 'a', entry, updatedAt: 5 }]);
	});

	it('keeps the game a character is for, even one this device doesn’t have', () => {
		const entry = { id: 'lamp', name: 'Lamp', team: 'townsfolk', ability: 'Glow.' };
		const parsed = parseSavedCharacters({
			version: 1,
			characters: [
				{ savedId: 'a', entry, game: BAR_THE_DOORS.id, updatedAt: 1 },
				{ savedId: 'b', entry, game: 'chess', updatedAt: 1 }
			]
		});
		expect(parsed.characters.map((c) => c.game)).toEqual([BAR_THE_DOORS.id, 'chess']);
	});
});
