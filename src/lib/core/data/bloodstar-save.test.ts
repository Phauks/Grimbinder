import { describe, expect, it } from 'vitest';
import { characterEntry, fieldsFromEntry } from '#lib/core/rules/character-builder.ts';
import { readConnectorScript } from '#lib/core/connectors/connector-file.ts';
import { gameData } from '#lib/core/model/fixtures.test-support.ts';
import { bloodstarScript, isBloodstarSave } from './bloodstar-save.ts';
import { readAlmanac, readCredit, ALMANAC_SECTION_MAX } from './character-about.ts';
import { loadScript } from './script.ts';

/** A save in the shape Bloodstar writes, with characters of our own. */
const SAVE = {
	meta: { name: 'Harbour Nights', author: 'Sam', logo: 'https://example.com/logo.png' },
	links: {
		script: 'https://bloodstar.clocktica.com/p/sam/harbour/script.json',
		almanac: 'https://bloodstar.clocktica.com/p/sam/harbour/almanac.html'
	},
	almanac: { synopsis: '<p>A port at night.</p>', overview: '<p>Boats &amp; fog.</p>' },
	firstNightOrder: ['idler', 'lamplighter', 'tidewatcher'],
	otherNightOrder: ['tidewatcher', 'lamplighter'],
	characterList: [
		{
			id: 'lamplighter',
			name: 'Lamplighter',
			team: 'townsfolk',
			ability: 'Each night, learn who is awake.',
			styledImage: 'https://example.com/lamp.png',
			firstNightReminder: 'Show who is awake.',
			otherNightReminder: 'Show who is awake.',
			characterReminderTokens: 'Lit\n\nOut',
			globalReminderTokens: '',
			attribution: 'Art by Kit',
			almanac: {
				flavor: '<p>Who&#39;s there?</p>',
				overview: '<p>The Lamplighter sees.</p>',
				howToRun: '<p>Wake them.</p><p>Point to each player.</p>',
				examples: [],
				tip: '<p>Stay <b>quiet</b>.</p>'
			}
		},
		{
			id: 'tidewatcher',
			name: 'Tidewatcher',
			team: 'demon',
			ability: 'Each night*, choose a player: they die. [+1 Outsider]',
			setup: true,
			special: 'showGrimoire',
			firstNightReminder: 'Nothing happens.',
			otherNightReminder: 'They choose a player.',
			almanac: []
		},
		{ id: 'idler', name: 'Idler', team: 'traveler', ability: 'You idle.', almanac: {} },
		{
			id: 'jinx1',
			name: 'Lamplighter&Tidewatcher',
			team: 'jinxes',
			ability: 'Only one may wake.'
		},
		{ id: 'jinx2', name: 'Idler', team: 'jinxes', ability: 'The Idler stays asleep.' },
		{ id: 'jinx3', name: 'Stranger', team: 'jinxes', ability: 'Nobody has this name.' }
	]
};

const data = gameData;

describe('a Bloodstar save', () => {
	it('is told apart from a script and other objects', () => {
		expect(isBloodstarSave(SAVE)).toBe(true);
		expect(isBloodstarSave([{ id: 'chef' }])).toBe(false);
		expect(isBloodstarSave({ characters: [] })).toBe(false);
	});

	it('loads with its night order, reminders, almanac and credit', () => {
		const { script, problems, ok } = loadScript(SAVE, data);
		expect(ok).toBe(true);
		expect(script!.name).toBe('Harbour Nights');
		expect(script!.meta).toMatchObject({
			author: 'Sam',
			almanac: SAVE.links.almanac,
			description: 'A port at night.\nBoats & fog.'
		});
		const [lamp, tide, idler] = script!.characters;
		expect(lamp).toMatchObject({
			flavor: "Who's there?",
			reminders: ['Lit', 'Out'],
			firstNight: 11,
			otherNight: 3,
			image: 'https://example.com/lamp.png',
			almanac: {
				overview: 'The Lamplighter sees.',
				howToRun: 'Wake them.\nPoint to each player.',
				tips: 'Stay quiet.'
			},
			credit: { by: 'Sam', art: 'Art by Kit', page: SAVE.links.almanac }
		});
		expect(tide).toMatchObject({ firstNight: 12, otherNight: 2, setup: true });
		expect(tide.almanac).toBeUndefined();
		expect(tide.special).toHaveLength(1);
		expect(idler.type).toBe('traveller');
		expect(script!.homebrewJinxes).toEqual([
			{ characters: ['lamplighter', 'tidewatcher'], reason: 'Only one may wake.' }
		]);
		// Named only one side: it stays readable, and the person is told.
		expect(idler.almanac?.howToRun).toBe('Jinx: The Idler stays asleep.');
		expect(problems.filter((p) => p.severity === 'warning').map((p) => p.where)).toEqual(
			expect.arrayContaining(['Idler', 'Stranger'])
		);
	});

	it('leaves no tag behind, even one hidden inside another', () => {
		const save = {
			...SAVE,
			characterList: [
				{ ...SAVE.characterList[0], almanac: { overview: '<p>A <<b>i>lamp</<b>i>.</p>' } }
			]
		};
		expect(bloodstarScript(save).script[1].almanac).toEqual({ overview: 'A lamp.' });
	});

	it('takes the author from its address when it names none', () => {
		const { script } = bloodstarScript({ ...SAVE, meta: { name: 'Harbour Nights' } });
		expect(script[0].author).toBe('sam');
	});

	it('reads as a script from a connector', () => {
		const found = readConnectorScript(SAVE);
		expect(found).toMatchObject({ name: 'Harbour Nights', author: 'Sam' });
		expect(Array.isArray(found!.json)).toBe(true);
	});

	it('keeps the almanac and credit through the Character builder', () => {
		const entry = bloodstarScript(SAVE).script[1];
		const again = characterEntry(fieldsFromEntry(entry as never));
		expect(again.almanac).toEqual(entry.almanac);
		expect(again.credit).toEqual(entry.credit);
	});
});

describe('what a script says about a character', () => {
	it('keeps only text, up to a length', () => {
		expect(readAlmanac({ overview: ' Hi ', howToRun: 3, other: 'no' })).toEqual({
			overview: 'Hi'
		});
		expect(readAlmanac({ tips: 'a'.repeat(ALMANAC_SECTION_MAX + 10) })!.tips).toHaveLength(
			ALMANAC_SECTION_MAX
		);
		expect(readAlmanac({ overview: '' })).toBeUndefined();
		expect(readAlmanac(['x'])).toBeUndefined();
	});

	it('links only to an https page', () => {
		expect(readCredit({ by: 'Sam', page: 'javascript:alert(1)' })).toEqual({ by: 'Sam' });
		expect(readCredit({ page: 'http://example.com' })).toBeUndefined();
		expect(readCredit({ page: 'https://example.com/a' })).toEqual({
			page: 'https://example.com/a'
		});
	});
});
