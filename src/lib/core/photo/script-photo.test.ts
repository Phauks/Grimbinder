import { describe, expect, it } from 'vitest';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { loadScript } from '#lib/core/data/script.ts';
import {
	bylineAuthor,
	photoScriptJson,
	likeness,
	plainText,
	readScriptLines,
	titleOf,
	type PhotoLine,
	type PhotoLineTrace
} from './script-photo.ts';

const data = testGameData();
const official = data.characters;
const tb = testGameScript('first-round');

/** A sheet as a reader returns it: the title, then each character's name and ability on one line. */
function sheet(
	title: string,
	rows: readonly { name: string; ability: string }[],
	typo: (name: string) => string = (n) => n
): PhotoLine[] {
	return [
		{ text: title, height: 40 },
		{ text: 'Townsfolk', height: 14 },
		...rows.map((r) => ({ text: `${typo(r.name)} ${r.ability}`, height: 12 }))
	];
}

describe('plainText and likeness', () => {
	it('forgives case, accents, punctuation and spaces', () => {
		expect(plainText('Card-Reader’s')).toBe('card readers');
		expect(plainText('Café')).toBe('cafe');
		expect(likeness(plainText('Bar keep'), plainText('Barkeep'))).toBe(1);
	});
});

describe('readScriptLines', () => {
	it('reads every character of a clean First Round sheet', () => {
		const reading = readScriptLines(sheet('First Round', tb.characters), official);
		expect(reading.found.map((f) => f.character.id)).toEqual(tb.characters.map((c) => c.id));
		expect(reading.found.every((f) => f.kind === 'matched')).toBe(true);
		expect(reading.title).toBe('First Round');
		expect(reading.unmatched).toEqual([]);
	});

	it('finds misread names by their ability text', () => {
		// Reader slips: 1 for l, rn for m, dropped letters.
		const slip = (n: string) => n.replace(/l/g, '1').replace(/m/g, 'rn').slice(0, -1);
		const reading = readScriptLines(sheet('First Rouncl', tb.characters, slip), official);
		expect(new Set(reading.found.map((f) => f.character.id))).toEqual(
			new Set(tb.characters.map((c) => c.id))
		);
	});

	it("reads a name through the reader's usual slips", () => {
		expect(likeness('irnpostor', 'impostor')).toBe(1);
		expect(likeness('fo1k her0', 'folk hero')).toBe(1);
		// The label an ability starts with is no slip.
		expect(likeness('night 1', 'nightl')).toBeLessThan(1);
	});

	it('marks a close name with no readable ability for the user to check', () => {
		const reading = readScriptLines([{ text: 'Cardreader' }, { text: 'Bankeep' }], official);
		expect(reading.found.map((f) => [f.character.id, f.kind])).toEqual([
			['cardreader', 'matched'],
			['barkeep', 'close']
		]);
	});

	it('names on lines of their own, with the ability on the next line', () => {
		const lines = tb.characters.flatMap((c) => [{ text: c.name }, { text: c.ability }]);
		const reading = readScriptLines(lines, official);
		expect(reading.found.map((f) => f.character.id)).toEqual(tb.characters.map((c) => c.id));
	});

	it('keeps a name it does not know as unmatched, and never a type heading', () => {
		const reading = readScriptLines(
			[
				{ text: 'My Own Script', height: 30 },
				{ text: 'Outsiders' },
				{ text: 'Ferryman' },
				{ text: 'Card Counter' }
			],
			official
		);
		expect(reading.found.map((f) => f.character.id)).toEqual(['cardcounter']);
		expect(reading.unmatched).toEqual(['Ferryman']);
		expect(reading.title).toBe('My Own Script');
	});

	it('skips noise and blank lines', () => {
		const reading = readScriptLines(
			[
				{ text: '' },
				{ text: '~ . ,' },
				{ text: '*Not the first night' },
				// An ability's last word on a line of its own, one letter from Apothecary.
				{ text: 'poisoned.' }
			],
			official
		);
		expect(reading.found).toEqual([]);
		expect(reading.unmatched).toEqual([]);
	});
});

describe('the import log', () => {
	it('tells how each line was read: by name, by ability, close, unmatched or the title', () => {
		const cardcounter = official.find((c) => c.id === 'cardcounter')!;
		const lines: PhotoLine[] = [
			{ text: 'Storm Front', height: 40 },
			{ text: 'Piano Player', height: 12 },
			{ text: cardcounter.ability, height: 12 },
			{ text: 'Tlegrph Oprtr', height: 12 },
			{ text: 'Zorblax Quint', height: 12 },
			{ text: '', height: 12 }
		];
		const traces: PhotoLineTrace[] = [];
		readScriptLines(lines, official, (t) => traces.push(t));
		expect(traces.map((t) => t.outcome)).toEqual([
			'title',
			'name',
			'ability',
			'close',
			'unmatched',
			'empty'
		]);
		expect(traces[1]).toMatchObject({ name: 'Piano Player', score: 1 });
		expect(traces[2]).toMatchObject({ name: 'Card Counter' });
		expect(traces[3]).toMatchObject({ name: 'Telegraph Operator' });
		const missed = traces[4];
		expect(missed.outcome === 'unmatched' && missed.nearest?.score).toBeLessThan(0.7);
	});
});

describe('the script a review makes', () => {
	it("keeps a custom character from the user's own scripts, with its ability", () => {
		const own = loadScript(
			[
				{ id: '_meta', name: 'Mine' },
				{ id: 'bard', name: 'Bard', team: 'townsfolk', ability: 'You start knowing a secret song.' }
			],
			data
		).script!;
		const bard = own.characters[0];
		const cardcounter = official.find((c) => c.id === 'cardcounter')!;
		const loaded = loadScript(photoScriptJson('Storm Front', [cardcounter, bard]), data);
		expect(loaded.problems.filter((p) => p.severity === 'error')).toEqual([]);
		expect(loaded.script?.name).toBe('Storm Front');
		expect(loaded.script?.characters.map((c) => [c.name, c.ability])).toEqual([
			['Card Counter', cardcounter.ability],
			['Bard', 'You start knowing a secret song.']
		]);
	});
});

describe('the author', () => {
	it('is read from a "By:" line under the title, which is never the title or a character', () => {
		// Trevor, 2026-11-06: "By: XXX should recognize as the author".
		const lines: PhotoLine[] = [
			{ text: 'Storm Front', height: 40 },
			{ text: 'By: Trevor Goldsmith', height: 14 },
			{ text: 'Piano Player', height: 12 },
			{ text: 'Card Counter', height: 12 }
		];
		const traces: PhotoLineTrace[] = [];
		const reading = readScriptLines(lines, official, (t) => traces.push(t));
		expect(reading.author).toBe('Trevor Goldsmith');
		expect(reading.title).toBe('Storm Front');
		expect(reading.unmatched).toEqual([]);
		expect(traces[1]).toMatchObject({ outcome: 'author', author: 'Trevor Goldsmith' });
		const script = loadScript(
			photoScriptJson(
				reading.title,
				reading.found.map((f) => f.character),
				reading.author
			),
			data
		).script;
		expect(script?.meta.author).toBe('Trevor Goldsmith');
	});

	it('reads "By name" and "by: name." but not an ability that starts with "By"', () => {
		expect(bylineAuthor('By Steven Medway')).toBe('Steven Medway');
		expect(bylineAuthor('by: Jams.')).toBe('Jams');
		expect(bylineAuthor('BY - Lau')).toBe('Lau');
		expect(
			bylineAuthor('By day, you may choose a player to learn whether they are good or evil')
		).toBe(undefined);
		expect(bylineAuthor('Bystander')).toBe(undefined);
	});

	it('is empty when the sheet has no byline', () => {
		expect(readScriptLines([{ text: 'Piano Player' }], official).author).toBe('');
	});
});

describe('the title', () => {
	it('is kept apart from a printed rule and a type heading on its line', () => {
		// Trevor's Kingfishing sheet (2026-11-10): the title sits on a rule that runs to a
		// "TOWNSFOLK" pill, read as dashes and a few stray letters.
		expect(titleOf('—Kingfishing———————————————— (ww')).toBe('Kingfishing');
		expect(titleOf('Kingfishing ———————— TOWNSFOLK')).toBe('Kingfishing');
		expect(titleOf('First Round')).toBe('First Round');
		expect(titleOf("Tom's Script!")).toBe("Tom's Script!");
	});
});

describe('custom characters on a sheet', () => {
	// Trevor, 2026-11-14 (picked A): with Custom characters on, names the app doesn't know
	// become new characters, with the ability printed beside them.
	const cardcounter = official.find((c) => c.id === 'cardcounter')!;
	const outlaw = official.find((c) => c.id === 'outlaw')!;
	const sheetLines: PhotoLine[] = [
		{ text: 'Storm Front', height: 40 },
		{ text: 'Townsfolk', height: 14 },
		{ text: `Card Counter ${cardcounter.ability}`, height: 12 },
		{ text: 'Ferryman Each night, choose a player: you learn whether', height: 12 },
		{ text: 'they were nominated today.', height: 12 },
		{ text: 'Outsiders', height: 14 },
		{ text: 'Streetsweeper', height: 12 },
		{ text: 'If you die by day, the Demon learns who you are.', height: 12 },
		{ text: 'Demons', height: 14 },
		{ text: `Outlaw ${outlaw.ability}`, height: 12 }
	];

	it('reads each one with its ability and the type heading above it', () => {
		const reading = readScriptLines(sheetLines, official);
		expect(reading.found.map((f) => f.character.id)).toEqual(['cardcounter', 'outlaw']);
		expect(
			reading.customs.map((c) => [c.character.id, c.character.type, c.character.ability])
		).toEqual([
			[
				'ferryman',
				'townsfolk',
				'Each night, choose a player: you learn whether they were nominated today.'
			],
			['streetsweeper', 'outsider', 'If you die by day, the Demon learns who you are.']
		]);
		expect(reading.customReads).toEqual(['Ferryman', 'Streetsweeper']);
		// With the switch off, both wait under Not matched, by name.
		expect(reading.unmatched).toEqual(['Ferryman', 'Streetsweeper']);
	});

	it('takes the type of the known characters around it when the sheet prints no headings', () => {
		const reading = readScriptLines(
			sheetLines.filter((l) => !['Townsfolk', 'Outsiders', 'Demons'].includes(l.text)),
			official
		);
		expect(reading.customs.map((c) => c.character.type)).toEqual(['townsfolk', 'townsfolk']);
	});

	it('loads as a script with the custom characters written out in full', () => {
		const reading = readScriptLines(sheetLines, official);
		const all = [...reading.found, ...reading.customs].map((f) => f.character);
		const loaded = loadScript(photoScriptJson('Storm Front', all), data);
		expect(loaded.problems.filter((p) => p.severity === 'error')).toEqual([]);
		const bell = loaded.script?.characters.find((c) => c.id === 'streetsweeper');
		expect(bell).toMatchObject({ type: 'outsider', name: 'Streetsweeper' });
		expect(loaded.script?.homebrew).toContain('ferryman');
	});
});

describe("a sheet's night order", () => {
	// Trevor, 2026-11-14: "we likely will want to scan night order if available".
	const cardcounter = official.find((c) => c.id === 'cardcounter')!;
	const outlaw = official.find((c) => c.id === 'outlaw')!;
	const page: PhotoLine[] = [
		{ text: 'Storm Front', height: 40 },
		{ text: `Card Counter ${cardcounter.ability}` },
		{ text: 'Ferryman Each night, choose a player: you learn whether they were nominated.' },
		{ text: `Outlaw ${outlaw.ability}` },
		{ text: 'First Night' },
		{ text: 'Dusk' },
		{ text: 'Minion Info' },
		{ text: 'Demon Info' },
		{ text: 'Ferryman' },
		{ text: 'Card Counter' },
		{ text: 'Dawn' },
		{ text: 'Other Nights' },
		{ text: 'Dusk' },
		{ text: 'Outlaw' },
		{ text: 'Ferryman' },
		{ text: 'Dawn' }
	];

	it('is read under its headings, custom characters and night steps included', () => {
		const reading = readScriptLines(page, official);
		expect(reading.night).toEqual({
			first: ['dusk', 'minioninfo', 'demoninfo', 'ferryman', 'cardcounter', 'dawn'],
			other: ['dusk', 'outlaw', 'ferryman', 'dawn']
		});
		expect(reading.customs.map((c) => c.character.id)).toEqual(['ferryman']);
		expect(reading.customReads).toEqual(['Ferryman']);
	});

	it("becomes the script's own night order, so the custom character has its place", () => {
		const reading = readScriptLines(page, official);
		const all = [...reading.found, ...reading.customs].map((f) => f.character);
		const script = loadScript(
			photoScriptJson('Storm Front', all, '', '', reading.night),
			data
		).script!;
		expect(script.meta.firstNight).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'ferryman',
			'cardcounter',
			'dawn'
		]);
		expect(script.meta.otherNight).toEqual(['dusk', 'outlaw', 'ferryman', 'dawn']);
	});

	it('ends at a line carrying an ability: a heading beside the characters is no night order', () => {
		const reading = readScriptLines(
			[
				{ text: 'First Night' },
				{ text: `Card Counter ${cardcounter.ability}` },
				{ text: `Outlaw ${outlaw.ability}` }
			],
			official
		);
		expect(reading.night).toBe(undefined);
		expect(reading.found.map((f) => f.character.id)).toEqual(['cardcounter', 'outlaw']);
	});

	it('is absent when the sheet prints none', () => {
		expect(readScriptLines([{ text: 'Card Counter' }, { text: 'Outlaw' }], official).night).toBe(
			undefined
		);
	});
});

describe('the title beside custom characters', () => {
	it('is never a custom character read with its ability, or a type heading', () => {
		const reading = readScriptLines(
			[
				{ text: 'Townsfolk', height: 14 },
				{
					text: 'Ferryman Each night, choose a player: you learn whether they were nominated.',
					height: 16
				},
				{ text: 'Card Counter', height: 12 },
				{ text: 'Outlaw', height: 12 }
			],
			official
		);
		expect(reading.title).toBe('');
		expect(reading.customs.map((c) => c.character.id)).toEqual(['ferryman']);
	});
});
