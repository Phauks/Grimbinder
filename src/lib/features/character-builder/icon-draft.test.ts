import { describe, expect, it } from 'vitest';
import { FIRST_OWN_COLOUR, ICON_COLOURS, type ImageColour } from '#lib/core/data/image-colour.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import {
	characterEntry,
	emptyCharacterFields,
	fieldsFromEntry,
	previewCharacter
} from '#lib/core/rules/character-builder.ts';
import { parseCharacterDraft } from './draft.ts';
import {
	colourFrom,
	ICON_LOOKS,
	iconTeams,
	picksFrom,
	withIcon,
	type IconLook
} from './icon-draft.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const FOX = '/data/icons/emoji/fox.svg';
const fields = { ...emptyCharacterFields(), id: 'fox', name: 'Fox', ability: 'You are a fox.' };

const NONE = { id: undefined, tone: undefined };
const GOOD = { id: 'good', tone: 'good' } as const;
const EVIL = { id: 'evil', tone: 'evil' } as const;
const LONERS = { id: 'loners', tone: undefined };
const pick = (look: IconLook) => ({ look, own: FIRST_OWN_COLOUR });

describe('the teams’ picks', () => {
	it('come back as they were saved, whatever each team has', () => {
		const teams = [NONE, GOOD, EVIL, LONERS];
		for (const a of ICON_LOOKS)
			for (const b of ICON_LOOKS)
				for (const picks of [
					[a, a, a, a],
					[a, b, b, b],
					[b, a, b, b],
					[b, b, b, a],
					[a, b, a, b]
				].map((looks) => looks.map((look) => pick(look))))
					expect(picksFrom(colourFrom(picks, teams, 0.5), teams)).toEqual(picks);
	});
	it('are saved as one colour when they agree, and as nothing for the picture’s own', () => {
		const teams = [GOOD, EVIL];
		expect(colourFrom([pick('team'), pick('team')], teams, 1)).toEqual({ colour: 'team' });
		expect(colourFrom([pick('red'), pick('red')], teams, 0.5)).toEqual({
			colour: ICON_COLOURS.red,
			strength: 0.5
		});
		expect(colourFrom([pick('none'), pick('none')], teams, 0.5)).toBeUndefined();
	});
	it('name only the teams that differ from their team’s colour', () => {
		expect(colourFrom([pick('team'), pick('own')], [GOOD, EVIL], 1)).toEqual({
			colour: 'team',
			teams: { evil: FIRST_OWN_COLOUR }
		});
		const some = [pick('none'), pick('team'), pick('team')];
		expect(colourFrom(some, [NONE, GOOD, EVIL], 1)).toEqual({ colour: 'team', noTeam: 'original' });
		// `noTeam` would change the Loners too.
		expect(colourFrom(some, [NONE, GOOD, LONERS], 1)).toEqual({
			colour: 'team',
			noTeam: 'original',
			teams: { loners: 'team' }
		});
	});
	it('read a colour saved before teams could differ', () => {
		const looks = (colour: ImageColour | undefined) =>
			picksFrom(colour, [NONE, GOOD, LONERS]).map(({ look }) => look);
		expect(looks({ colour: 'team', noTeam: 'original' })).toEqual(['none', 'team', 'none']);
		expect(looks({ colour: ICON_COLOURS.gold })).toEqual(['gold', 'gold', 'gold']);
		expect(looks(undefined)).toEqual(['none', 'none', 'none']);
	});
});

describe('withIcon', () => {
	it('keeps the picture and its colour through saving, editing and the draft', () => {
		const next = withIcon(fields, {
			image: FOX,
			imageColour: {
				colour: 'team',
				strength: 0.6,
				noTeam: 'original',
				teams: { evil: FIRST_OWN_COLOUR }
			}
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
	const ids = (type: string, ruleset = MAIN_GAME) => iconTeams(type, ruleset).map(({ id }) => id);
	it('are good and evil in Clocktower, with no team where a character may have none', () => {
		expect(ids('demon')).toEqual(['good', 'evil']);
		expect(ids('traveller')).toEqual([undefined, 'good', 'evil']);
		expect(ids('fabled')).toEqual([undefined]);
	});
	it('are every team of the game, whichever the type starts on', () => {
		const game = rulesetById(BAR_THE_DOORS.id)!;
		for (const type of game.types.filter((t) => t.alignment && t.role !== 'rule'))
			expect(ids(type.id, game)).toEqual(game.alignments.map(({ id }) => id));
	});
});
