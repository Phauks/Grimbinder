import { describe, expect, it } from 'vitest';
import { cardList, groupedCards } from './card-list.ts';
import type { Piece, PieceSides } from './pieces.ts';

const BACK = 'b'.repeat(64);
const card = (words: string, deck?: string, about?: string): PieceSides => ({
	front: { words, ...(about ? { about } : {}), picture: { file: words.padEnd(64, '0') } },
	back: { ...(deck ? { words: deck } : {}), picture: { file: BACK } }
});
const pile = (cards: PieceSides[], more: Partial<Piece> = {}): Piece => ({
	id: 'somewhere',
	shape: 'card',
	x: 1,
	y: 1,
	z: 1,
	turn: 0,
	pile: cards,
	...more
});
const names = (pieces: Piece[]) => cardList(pieces).map(({ face }) => face.words);

describe("the list of a game's cards", () => {
	it('is in the order of their names, each once, whatever the deck is in', () => {
		const [baker, cook, maid] = ['Baker', 'Cook', 'Maid'].map((name) => card(name, 'Roles'));
		const one = cardList([pile([maid, cook, cook, baker], { down: true })]);
		expect(one.map(({ face }) => face.words)).toEqual(['Baker', 'Cook', 'Maid']);
		expect(cardList([pile([baker, maid]), pile([cook], { id: 'other' })])).toEqual(one);
		expect(JSON.stringify(one)).not.toContain('somewhere');
	});

	it('puts a loose card with the deck that has its back, and one with no deck last', () => {
		const lone = { front: { words: 'Alone' }, back: {} };
		const list = cardList([pile([lone]), pile([card('Baker')]), pile([card('Cook', 'Roles')])]);
		expect(list.map(({ deck, face }) => [deck, face.words])).toEqual([
			['Roles', 'Baker'],
			['Roles', 'Cook'],
			[undefined, 'Alone']
		]);
	});

	it('has the cards in a bag, and nothing that is no card or has nothing on it', () => {
		const bag = pile([{ front: { words: 'Box' }, back: {} }], {
			shape: 'bag',
			inside: [
				{ shape: 'card', pile: [card('Cook')] },
				{ shape: 'token', pile: [card('Coin')] }
			]
		});
		const blank = { front: { colour: 'white' }, back: {} };
		expect(names([bag, pile([blank]), pile([card('Hut')], { shape: 'board' })])).toEqual(['Cook']);
	});

	it('is searched by name and by what is written about a card', () => {
		const list = cardList([
			pile([card('Cook', 'Roles', 'Feeds a guest'), card('Maid', 'Roles', 'Sees a guest')]),
			pile([{ front: { words: 'Guest list' }, back: {} }])
		]);
		const found = (find: string) =>
			groupedCards(list, find).map(({ deck, cards }) => [deck, cards.map((c) => c.face.words)]);
		expect(found('')).toEqual([
			['Roles', ['Cook', 'Maid']],
			[undefined, ['Guest list']]
		]);
		expect(found('GUEST feeds')).toEqual([['Roles', ['Cook']]]);
		expect(found('dragon')).toEqual([]);
	});
});
