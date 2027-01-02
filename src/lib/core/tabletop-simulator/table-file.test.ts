import { describe, expect, it } from 'vitest';
import { tableSave } from './save-file.ts';
import { pictureLink } from './save-json.ts';
import { isTableFile, readTableFile } from './table-file.ts';

const sheet = {
	FaceURL: 'https://example.org/faces.png',
	BackURL: 'https://example.org/back.png',
	NumWidth: 3,
	NumHeight: 2
};
const table = (ObjectStates: unknown[], more = {}) => ({ SaveName: 'Inn', ObjectStates, ...more });
const read = (pieces: unknown[], more = {}) => readTableFile(table(pieces, more))!;
const token = (url: string, Nickname = '') => ({
	Name: 'Custom_Token',
	Nickname,
	CustomImage: { ImageURL: url }
});

describe('readTableFile', () => {
	it('reads back a table we made', () => {
		const back = readTableFile(
			JSON.parse(
				JSON.stringify(
					tableSave({
						name: 'Werewolf',
						back: 'https://example.org/back.png',
						characters: [
							{
								name: 'Villager',
								ability: 'You have no ability.',
								face: 'https://example.org/villager.png',
								reminders: [],
								copies: 3
							},
							{
								name: 'Seer',
								ability: 'Each night, look at one player.',
								face: 'https://example.org/seer.png',
								reminders: [{ name: 'Seen', picture: 'https://example.org/seen.png' }]
							}
						],
						notes: [{ title: 'Rules', body: 'The village wins.' }]
					})
				)
			)
		)!;
		expect(back.name).toBe('Werewolf');
		expect(back.notes).toEqual([{ title: 'Rules', body: 'The village wins.' }]);
		expect(back.groups.map((g) => [g.kind, g.name])).toEqual([
			['deck', 'Werewolf'],
			['bag', 'Reminders'],
			['backs', '']
		]);
		expect(back.groups[0]!.pictures).toMatchObject([
			{ name: 'Villager', words: 'You have no ability.', copies: 3, use: 'character' },
			{ name: 'Seer', copies: 1, use: 'character' }
		]);
		expect(back.groups[1]!.pictures).toMatchObject([
			{ name: 'Seen', use: 'reminder', of: 'https://example.org/seer.png' }
		]);
		expect(back.groups[2]!.pictures).toMatchObject([{ use: 'out' }]);
	});

	it("finds a card's square on its deck's sheet when the card names no sheet", () => {
		const { groups } = read([
			{
				Name: 'DeckCustom',
				CustomDeck: { 12: sheet },
				ContainedObjects: [
					{ Name: 'Card', CardID: 1204 },
					{ Name: 'Card', CardID: 1204, Nickname: '[b]Seer[/b]' },
					{ Name: 'Card', CardID: 1200 }
				]
			}
		]);
		expect(groups[0]!.pictures).toMatchObject([
			{ square: { columns: 3, rows: 2, at: 4 }, copies: 2, name: 'Seer' },
			{ square: { columns: 3, rows: 2, at: 0 }, copies: 1, name: '' }
		]);
	});

	it('leaves out notes with no words in them', () => {
		const { notes } = read([], {
			Note: '\u25c0',
			TabStates: { 0: { title: 'Rules', body: 'Vote.' }, 1: { title: 'Blue', body: '' } }
		});
		expect(notes).toEqual([{ title: 'Rules', body: 'Vote.' }]);
	});

	it('reads a deck that lists only its card numbers', () => {
		const { groups } = read([{ Name: 'Deck', DeckIDs: [100, 101], CustomDeck: { 1: sheet } }]);
		expect(groups[0]!.pictures).toHaveLength(2);
	});

	it('keeps a bag before the decks inside it, and names them after it', () => {
		const { groups } = read([
			{
				Name: 'Bag',
				Nickname: 'Expansion',
				ContainedObjects: [
					{ Name: 'Deck', DeckIDs: [100], CustomDeck: { 1: sheet } },
					token('https://example.org/a.png')
				]
			}
		]);
		expect(groups.map((g) => [g.kind, g.name])).toEqual([
			['bag', 'Expansion'],
			['deck', 'Expansion'],
			['backs', '']
		]);
	});

	it('counts what it leaves out: models, playing cards and pictures on one computer', () => {
		const found = read([
			{ Name: 'Custom_Model' },
			{ Name: 'Card', CardID: 5 },
			token('file:///C:/pictures/a.png')
		]);
		expect(found).toMatchObject({ groups: [], leftOut: 2, unreachable: 1 });
	});

	it('says that a table has scripts, without keeping them', () => {
		expect(read([]).scripted).toBe(false);
		const found = read([{ Name: 'BlockSquare', LuaScript: 'print("hello")' }]);
		expect(found.scripted).toBe(true);
		expect(JSON.stringify(found)).not.toContain('hello');
	});

	it('has no name for a table nobody named', () => {
		expect(readTableFile({ SaveName: 'None', GameMode: 'None', ObjectStates: [] })!.name).toBe('');
	});

	it('survives a file made to break it', () => {
		let deep: unknown = token('https://example.org/a.png');
		for (let i = 0; i < 5000; i++) deep = { Name: 'Bag', ContainedObjects: [deep] };
		expect(read([deep, null, 4, { Name: 'Card', CardID: 'x' }, { Name: 'Deck' }]).groups).toEqual(
			[]
		);
	});

	it('is not fooled by our own files', () => {
		expect(isTableFile({ name: 'Werewolf', characters: [] })).toBe(false);
		expect(isTableFile([{ id: '_meta' }])).toBe(false);
		expect(readTableFile(null)).toBeUndefined();
	});
});

describe('pictureLink', () => {
	it("moves Steam's old links to where the pictures are now", () => {
		expect(pictureLink('http://cloud-3.steamusercontent.com/ugc/1/AB/')).toBe(
			'https://steamusercontent-a.akamaihd.net/ugc/1/AB/'
		);
	});
	it('asks Google Drive, Dropbox and Imgur where a browser may read the picture', () => {
		const drive = 'https://lh3.googleusercontent.com/d/1Hvr3tUZpWWxBZ=s0';
		const moved = {
			'https://drive.google.com/uc?export=download&id=1Hvr3tUZpWWxBZ': drive,
			'http://drive.google.com/file/d/1Hvr3tUZpWWxBZ/view': drive,
			'https://www.dropbox.com/s/0ynjqad5/card.png?dl=1':
				'https://dl.dropboxusercontent.com/s/0ynjqad5/card.png?dl=1',
			'http://imgur.com/riRi11M.jpg': 'https://i.imgur.com/riRi11M.jpg'
		};
		for (const [link, there] of Object.entries(moved)) expect(pictureLink(link)).toBe(there);
	});
	it('leaves every other link as it is', () => {
		for (const link of ['https://imgur.com/a/riRi11M', 'https://notdropbox.com/s/a.png'])
			expect(pictureLink(link)).toBe(link);
	});
	it('refuses a link that is no web page', () => {
		for (const link of ['javascript:alert(1)', 'data:image/png;base64,AA', 'x', '', 4])
			expect(pictureLink(link)).toBeUndefined();
	});
});
