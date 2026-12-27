import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { chooseScanGame, namedCast, scanFit, type ScanCandidate } from './scan-games.ts';
import { photoScriptJson, readScriptLines, sheetWords } from './script-photo.ts';

const lines = (...texts: string[]) => texts.map((text) => ({ text }));
const bar = namedCast([
	'Barkeep',
	'Card Counter',
	'Piano Player',
	'Bouncer',
	'Card Sharp',
	'Drifter'
]);
const farm = namedCast(['Homesteader', 'Miller', 'Shepherd', 'Blacksmith', 'Baker', 'Fisher']);

/** A game that names its types its own way. */
const tavern: Ruleset = {
	...MAIN_GAME,
	id: 'tavern',
	name: 'Tavern',
	types: MAIN_GAME.types.map((type) =>
		type.id === 'minion'
			? { ...type, one: 'Henchman', many: 'Henchmen' }
			: type.id === 'demon'
				? { ...type, one: 'Beast', many: 'Beasts' }
				: type
	)
};

const fit = (score: number, rows: number) => ({ score, names: Math.floor(score), rows });
const game = (id: string, score: number, rows = 25): ScanCandidate => ({
	id,
	fit: fit(score, rows)
});

describe('how a cast fits a sheet', () => {
	it('counts the names on it, a close reading for half', () => {
		const read = lines('Barkeep', 'Card Counter', 'Bounccr', 'Something Else');
		expect(scanFit(read, bar)).toEqual({ score: 2.5, names: 3, rows: 4 });
		// The top line it can't place is taken as the title.
		expect(scanFit(read, farm)).toEqual({ score: 0, names: 0, rows: 3 });
	});

	it('takes no name from the end of an ability or from the byline', () => {
		expect(scanFit(lines('Card Sharp.', 'By: Drifter'), bar).names).toBe(0);
	});
});

describe('which game a sheet is for', () => {
	it('is the game here that fits, the usual one winning a tie', () => {
		expect(chooseScanGame([game('usual', 3), game('other', 24)])).toEqual({
			kind: 'device',
			id: 'other'
		});
		expect(chooseScanGame([game('usual', 20), game('other', 20)])).toEqual({
			kind: 'device',
			id: 'usual'
		});
	});

	it('is the usual one while nothing read could be a character', () => {
		expect(chooseScanGame([game('usual', 0, 0), game('other', 0, 0)])).toEqual({
			kind: 'device',
			id: 'usual'
		});
	});

	it('asks the Workshop when none here fits', () => {
		expect(chooseScanGame([game('usual', 4)])).toEqual({ kind: 'ask' });
		// Plenty of names, but most of the sheet unread.
		expect(chooseScanGame([game('usual', 8, 30)])).toEqual({ kind: 'ask' });
	});

	it('takes a Workshop game that fits far better', () => {
		expect(chooseScanGame([game('usual', 4)], [game('item', 25)])).toEqual({
			kind: 'workshop',
			id: 'item'
		});
	});

	it('keeps a sheet of mostly custom characters with its game here', () => {
		expect(chooseScanGame([game('usual', 8, 30)], [game('item', 9)])).toEqual({
			kind: 'device',
			id: 'usual'
		});
	});

	it('keeps a part of a sheet with its game here', () => {
		expect(chooseScanGame([game('usual', 3, 3)], [])).toEqual({ kind: 'device', id: 'usual' });
	});

	it('leaves the choice to the person when no game has the names', () => {
		expect(chooseScanGame([game('usual', 1)], [game('item', 2)])).toEqual({ kind: 'none' });
		expect(chooseScanGame([], [])).toEqual({ kind: 'none' });
	});
});

describe('a game’s own words on its sheet', () => {
	const words = sheetWords(tavern, bar);

	it('reads its headings as types and its night steps as steps', () => {
		const read = readScriptLines(
			lines(
				'First Night',
				'Beast info',
				'Barkeep',
				'Card Sharp',
				'Henchmen',
				'Lamplighter Each night choose one player to see clearly'
			),
			namedCast(['Barkeep', 'Card Sharp']),
			undefined,
			words
		);
		expect(read.night?.first).toEqual(['demoninfo', '0', '1']);
		expect(read.unmatched).not.toContain('Henchmen');
	});

	it('keeps a type’s name as a character’s when one is called that', () => {
		expect(sheetWords(tavern, namedCast(['Beast'])).headings.beast).toBeUndefined();
		expect(words.headings.beast).toBe('demon');
	});
});

describe('the script of a Library game’s sheet', () => {
	const entry = { id: '0', name: 'Barkeep', team: 'townsfolk', ability: '', rules: { kept: true } };

	it('carries the game and writes its characters as its file does', () => {
		const json = photoScriptJson('Round one', [bar[0]], '', '', undefined, {
			ruleset: tavern,
			characters: [entry],
			scripts: []
		});
		expect(json[0]).toMatchObject({ id: '_meta', name: 'Round one', game: { id: 'tavern' } });
		expect(json[1]).toEqual(entry);
	});
});
