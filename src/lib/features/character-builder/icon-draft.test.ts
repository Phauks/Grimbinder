import { describe, expect, it } from 'vitest';
import { FIRST_OWN_COLOUR } from '#lib/core/data/image-colour.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import {
	characterEntry,
	emptyCharacterFields,
	fieldsFromEntry,
	previewCharacter
} from '#lib/core/rules/character-builder.ts';
import { parseCharacterDraft } from './draft.ts';
import { colourOf, ICON_LOOKS, iconTeams, lookOf, withIcon } from './icon-draft.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const FOX = '/data/icons/emoji/fox.svg';
const fields = { ...emptyCharacterFields(), id: 'fox', name: 'Fox', ability: 'You are a fox.' };

describe('looks', () => {
	it('come back as they were saved', () => {
		for (const look of ICON_LOOKS) expect(lookOf(colourOf(look, FIRST_OWN_COLOUR, 0.5))).toBe(look);
	});
	it('keep the original colours with no team only in the team’s look', () => {
		expect(colourOf('team', FIRST_OWN_COLOUR, 1, true)).toEqual({
			colour: 'team',
			noTeam: 'original'
		});
		expect(colourOf('red', FIRST_OWN_COLOUR, 1, true)).not.toHaveProperty('noTeam');
	});
});

describe('withIcon', () => {
	it('keeps the picture and its colour through saving, editing and the draft', () => {
		const next = withIcon(fields, {
			image: FOX,
			imageColour: { colour: 'team', strength: 0.6, noTeam: 'original' }
		});
		const entry = characterEntry(next);
		expect(entry).toMatchObject({ image: FOX, imageColour: next.imageColour });
		expect(fieldsFromEntry(entry)).toEqual(expect.objectContaining(next));
		expect(previewCharacter(next)).toMatchObject({ image: FOX, imageColour: next.imageColour });
		expect(parseCharacterDraft({ version: 1, fields: next }).fields).toEqual(next);
	});
	it('takes the colour and the other teams’ pictures away with the icon', () => {
		const coloured = { ...fields, image: FOX, otherImages: ['b'], imageColour: { colour: 'team' } };
		expect(withIcon(coloured, { image: '' })).toEqual(fields);
	});
	it('keeps the other teams’ pictures of a character edited for something else', () => {
		const image = ['https://example.test/good.png', 'https://example.test/evil.png'];
		const edited = { ...fieldsFromEntry({ ...characterEntry(fields), image }), name: 'Vixen' };
		expect(characterEntry(edited).image).toEqual(image);
	});
});

describe('iconTeams', () => {
	const ids = (type: string, ruleset = MAIN_GAME) => iconTeams(type, ruleset).map((a) => a?.id);
	it('are good and evil in Clocktower, with no team where a character may have none', () => {
		expect(ids('demon')).toEqual(['good', 'evil']);
		expect(ids('traveller')).toEqual([undefined, 'good', 'evil']);
		expect(ids('fabled')).toEqual([undefined]);
	});
	it('always hold the type’s own team', () => {
		const game = rulesetById(BAR_THE_DOORS.id)!;
		for (const type of game.types.filter((t) => t.alignment && t.role !== 'rule'))
			expect(ids(type.id, game)).toContain(type.alignment);
	});
});
