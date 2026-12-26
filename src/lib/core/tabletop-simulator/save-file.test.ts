import { describe, expect, it } from 'vitest';
import { tableSave, type TableGame } from './save-file.ts';

const game: TableGame = {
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
			reminders: [
				{ name: 'Seen', picture: 'https://example.org/seer-token.png' },
				{ name: 'Seen', picture: 'https://example.org/seer-token.png' }
			]
		}
	],
	notes: [{ title: 'Rules', body: 'The village wins when the Werewolves are gone.' }]
};

type Saved = {
	Name: string;
	GUID: string;
	Nickname: string;
	CardID?: number;
	DeckIDs?: number[];
	CustomDeck?: Record<string, { FaceURL: string; NumWidth: number; NumHeight: number }>;
	ContainedObjects?: Saved[];
};

const objects = (list: Saved[]): Saved[] =>
	list.flatMap((o) => [o, ...objects(o.ContainedObjects ?? [])]);

describe('tableSave', () => {
	const saved = tableSave(game);
	const [deck, bag] = saved.ObjectStates as Saved[];

	it('deals one deck with every copy of every card', () => {
		expect(deck!.Name).toBe('Deck');
		expect(deck!.DeckIDs).toEqual([100, 100, 100, 200]);
		expect(deck!.ContainedObjects!.map((c) => c.Nickname)).toEqual([
			'Villager',
			'Villager',
			'Villager',
			'Seer'
		]);
	});

	it('points each card number at its own picture', () => {
		for (const card of deck!.ContainedObjects!) {
			const sheet = card.CustomDeck![String(Math.floor(card.CardID! / 100))]!;
			expect(card.CardID! % 100).toBeLessThan(sheet.NumWidth * sheet.NumHeight);
			expect(sheet.FaceURL).toBe(`https://example.org/${card.Nickname.toLowerCase()}.png`);
		}
	});

	it('bags a token for every reminder, duplicates included', () => {
		expect(bag!.Name).toBe('Bag');
		expect(bag!.ContainedObjects!.map((t) => t.Nickname)).toEqual(['Seen', 'Seen']);
	});

	it('gives every object its own id', () => {
		const ids = objects(saved.ObjectStates as Saved[]).map((o) => o.GUID);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('writes each note as a notebook tab, and no script', () => {
		expect(saved.TabStates[0]).toMatchObject({ title: 'Rules', id: 0 });
		expect(saved.LuaScript).toBe('');
	});

	it('lays a lone card on the table without a deck, and no empty bag', () => {
		const one = tableSave({
			...game,
			characters: [game.characters[0]!].map((c) => ({ ...c, copies: 1 }))
		});
		expect((one.ObjectStates as Saved[]).map((o) => o.Name)).toEqual(['Card']);
	});
});
