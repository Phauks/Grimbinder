import { describe, expect, it } from 'vitest';
import { readAnyGameFile } from '#lib/core/modes/kept-files.ts';
import type { TableFile, TablePicture } from './table-file.ts';
import { characterKeys, gameFromTable, isUnfinished, tablePictures } from './to-game.ts';

const picture = (key: string, more: Partial<TablePicture> = {}): TablePicture => ({
	key,
	url: `https://example.org/${key}.png`,
	name: key,
	words: '',
	copies: 1,
	use: 'character',
	side: 'good',
	...more
});
const table = (pictures: TablePicture[], more: Partial<TableFile> = {}): TableFile => ({
	name: 'The Frozen Inn',
	groups: [{ name: 'Roles', kind: 'deck', pictures }],
	notes: [],
	leftOut: 0,
	unreachable: 0,
	scripted: false,
	...more
});
const options = { taken: [], unnamed: (n: number) => `Character ${n}` };
const PIXEL =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const inn = table([
	picture('Seer', { words: 'Each night, look at one player.' }),
	picture('Wolf', { side: 'evil', copies: 2 }),
	picture('seen', { name: 'Seen', use: 'reminder', of: 'Seer', copies: 2 }),
	picture('stray', { name: 'Stray', use: 'reminder' }),
	picture('back', { use: 'out' })
]);

describe('gameFromTable', () => {
	it('has the sorted characters on their sides, with their pictures and reminders', () => {
		const game = gameFromTable(inn, new Map([['Seer', PIXEL]]), options);
		expect(game).toMatchObject({ id: 'the-frozen-inn', name: 'The Frozen Inn', kind: 'game' });
		expect(game.characters).toEqual([
			{
				id: 'seer',
				name: 'Seer',
				team: 'good',
				ability: 'Each night, look at one player.',
				image: PIXEL,
				reminders: ['Seen', 'Seen']
			},
			{
				id: 'wolf',
				name: 'Wolf',
				team: 'evil',
				ability: '',
				special: [{ type: 'selection', name: 'bag-duplicate' }]
			}
		]);
	});

	it('is marked as imported when it holds pictures from the table, which nobody may print', () => {
		const copied = gameFromTable(inn, new Map([['Seer', PIXEL]]), options);
		expect(copied.imported).toBe(true);
		expect(gameFromTable(inn, new Map(), options)).not.toHaveProperty('imported');
	});

	it('is a game the app reads once each side has a way to win, which no table says', () => {
		const game = gameFromTable(inn, new Map([['Seer', PIXEL]]), options);
		const read = readAnyGameFile(game);
		expect(read.ok ? [] : read.issues).toEqual([
			'game.alignments[0].win: no way to win',
			'game.alignments[1].win: no way to win'
		]);
		const parts = game.game as { alignments: object[] };
		const won = parts.alignments.map((side) => ({ ...side, win: [{ aliveAtMost: 2 }] }));
		expect(readAnyGameFile({ ...game, game: { ...parts, alignments: won } }).ok).toBe(true);
	});

	it('numbers a character with no name, and keeps every id apart', () => {
		const game = gameFromTable(
			table([
				picture('a', { name: 'Seer' }),
				picture('b', { name: 'Seer' }),
				picture('c', { name: ' ' })
			]),
			new Map(),
			{ ...options, taken: ['the-frozen-inn'] }
		);
		expect(game.id).toBe('the-frozen-inn-2');
		expect(game.characters).toMatchObject([
			{ id: 'seer' },
			{ id: 'seer-2' },
			{ id: 'character-3', name: 'Character 3' }
		]);
	});

	it('describes the game with the notes that fit', () => {
		const notes = [
			{ title: 'Rules', body: 'The village wins.' },
			{ title: 'Strategy', body: 'x'.repeat(3000) }
		];
		expect(gameFromTable(table([], { notes }), new Map(), options).about).toBe(
			'Rules\n\nThe village wins.'
		);
	});
});

it('says what still needs a name or a character', () => {
	const all = tablePictures(inn);
	const keys = characterKeys(all);
	expect(all.filter((p) => isUnfinished(p, keys)).map((p) => p.key)).toEqual(['stray']);
	expect(isUnfinished(picture('x', { name: '' }), keys)).toBe(true);
	expect(isUnfinished(picture('x', { name: '', use: 'out' }), keys)).toBe(false);
});
