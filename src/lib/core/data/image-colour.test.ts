import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { loadScript, scriptToJson } from './script.ts';
import { ICON_COLOURS, imageColourFor, parseImageColour } from './image-colour.ts';
import { Issues } from './validate.ts';

const BLUE = ICON_COLOURS.blue;
const read = (raw: unknown) => {
	const issues = new Issues();
	return { value: parseImageColour(raw, 'imageColour', issues), problems: issues.list.length };
};

describe('parseImageColour', () => {
	it('reads the team’s colour, or one colour, with a strength', () => {
		expect(read({ colour: 'team' })).toEqual({ value: { colour: 'team' }, problems: 0 });
		expect(read({ colour: BLUE.toUpperCase(), strength: 0.5 }).value).toEqual({
			colour: BLUE,
			strength: 0.5
		});
		expect(read({ colour: BLUE, strength: 1 }).value).toEqual({ colour: BLUE });
		expect(read({ colour: 'team', noTeam: 'original' }).value).toEqual({
			colour: 'team',
			noTeam: 'original'
		});
		// It says nothing about one colour for everyone.
		expect(read({ colour: BLUE, noTeam: 'original' }).value).toEqual({ colour: BLUE });
	});
	it('reads another colour for some teams, or for no team', () => {
		const teams = { evil: BLUE.toUpperCase(), good: 'original', lovers: 'team' };
		expect(read({ colour: 'team', noTeam: BLUE.toUpperCase(), teams }).value).toEqual({
			colour: 'team',
			noTeam: BLUE,
			teams: { ...teams, evil: BLUE }
		});
		expect(read({ colour: BLUE, teams: {} }).value).toEqual({ colour: BLUE });
	});
	it('refuses anything else', () => {
		for (const raw of [
			'team',
			{},
			{ colour: 'red' },
			{ colour: BLUE.slice(0, 4) },
			{ colour: 'url(x)' }
		])
			expect(read(raw)).toEqual({ value: undefined, problems: 1 });
		for (const strength of [0, 2, '1', NaN])
			expect(read({ colour: 'team', strength })).toEqual({ value: undefined, problems: 1 });
		for (const noTeam of ['grey', 'team', 1])
			expect(read({ colour: 'team', noTeam })).toEqual({ value: undefined, problems: 1 });
		for (const teams of ['evil', [BLUE], { evil: 'red' }, { evil: null }])
			expect(read({ colour: 'team', teams })).toEqual({ value: undefined, problems: 1 });
	});
});

describe('imageColourFor', () => {
	it('is the team’s colour, grey with no colour, purple with no team, or the one colour for everyone', () => {
		const team = { colour: 'team' };
		expect(imageColourFor(team, 'good', 'good')).toBe(ICON_COLOURS.blue);
		expect(imageColourFor(team, 'evil', 'evil')).toBe(ICON_COLOURS.red);
		expect(imageColourFor(team, 'elves', 'team-green')).toBe(ICON_COLOURS.green);
		expect(imageColourFor(team, undefined, undefined)).toBe(ICON_COLOURS.purple);
		expect(imageColourFor(team, 'other', undefined)).toBe(ICON_COLOURS.grey);
		expect(imageColourFor({ colour: BLUE }, 'evil', 'evil')).toBe(BLUE);
	});
	it('is the picture’s own with no team, or a team with no colour, when it asks for that', () => {
		const team = { colour: 'team', noTeam: 'original' } as const;
		expect(imageColourFor(team, undefined, undefined)).toBeUndefined();
		expect(imageColourFor(team, 'other', undefined)).toBeUndefined();
		expect(imageColourFor(team, 'evil', 'evil')).toBe(ICON_COLOURS.red);
	});
	it('is a team’s own when it has one, and the others’ as before', () => {
		const teams = { evil: ICON_COLOURS.gold, vampires: 'original', other: 'team' };
		const each = { colour: 'team', noTeam: ICON_COLOURS.green, teams };
		expect(imageColourFor(each, 'evil', 'evil')).toBe(ICON_COLOURS.gold);
		expect(imageColourFor(each, 'vampires', 'team-purple')).toBeUndefined();
		expect(imageColourFor(each, 'other', undefined)).toBe(ICON_COLOURS.grey);
		expect(imageColourFor(each, 'good', 'good')).toBe(ICON_COLOURS.blue);
		expect(imageColourFor(each, undefined, undefined)).toBe(ICON_COLOURS.green);
		expect(imageColourFor({ colour: BLUE, teams }, 'evil', 'evil')).toBe(ICON_COLOURS.gold);
		// A team named like something every object has.
		expect(imageColourFor(each, 'constructor', 'evil')).toBe(ICON_COLOURS.red);
	});
});

describe('a script’s own character with a coloured icon', () => {
	const data = committedGameData();
	const entry = {
		id: 'lamplighter',
		name: 'Lamplighter',
		team: 'townsfolk',
		ability: 'You learn a lamp.',
		image: '/data/icons/emoji/candle.svg'
	};
	const script = (imageColour: unknown) =>
		loadScript([{ id: '_meta', name: 'Lamps' }, 'imp', { ...entry, imageColour }], data);

	it('keeps the colour when it is loaded, saved and loaded again', () => {
		const colour = { colour: 'team', strength: 0.4, teams: { evil: 'original' } };
		const loaded = script(colour).script!;
		const again = loadScript(scriptToJson(loaded), data).script!;
		for (const { characters } of [loaded, again])
			expect(characters.find((c) => c.id === 'lamplighter')?.imageColour).toEqual(colour);
	});
	it('still loads, in its own colours, when the colour can’t be read', () => {
		const { script: loaded, problems } = script({ colour: 'blue-ish' });
		const lamp = loaded!.characters.find((c) => c.id === 'lamplighter');
		expect(lamp?.image).toBe(entry.image);
		expect(lamp?.imageColour).toBeUndefined();
		expect(problems.some((p) => p.message.includes('icon’s colour'))).toBe(true);
	});
});
