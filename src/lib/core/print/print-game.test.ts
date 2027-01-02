import { describe, expect, it } from 'vitest';
import type { GameFile } from '#lib/core/modes/types.ts';
import werewolf from '#lib/core/testing/games/werewolf.game.json';
import {
	CARD_SIZES,
	countOf,
	inPages,
	pageGrid,
	pieceFiles,
	printedGame,
	printPixels,
	textPages,
	TOKEN_GAP,
	TOKEN_SIZE
} from './print-game.ts';

const LETTER = [8.5, 11] as const;
const A4 = [210 / 25.4, 297 / 25.4] as const;

describe('printPixels', () => {
	// The Game Crafter's product list, 2027-01-01.
	it.each([
		['poker', 825, 1125],
		['mini', 600, 825],
		['tarot', 900, 1500],
		['square', 1125, 1125]
	] as const)('draws a %s card at the size The Game Crafter asks for', (size, width, height) => {
		expect(printPixels(CARD_SIZES[size])).toEqual({ width, height });
	});

	it('draws a token at the size it asks for', () => {
		expect(printPixels(TOKEN_SIZE)).toEqual({ width: 375, height: 375 });
	});
});

describe('printedGame', () => {
	const game = printedGame(werewolf as unknown as GameFile);

	it('has a card for every character, and enough Villagers for the biggest table', () => {
		const copies = Object.fromEntries(game.cards.map((c) => [c.character.name, c.copies]));
		expect(copies.Villager).toBeGreaterThan(1);
		expect(copies.Seer).toBe(1);
		expect(countOf(game.cards)).toBeGreaterThan(game.cards.length);
	});

	it('has each different token once, with how many', () => {
		const keys = game.tokens.map((t) => `${t.character.id} ${t.words}`);
		expect(new Set(keys).size).toBe(keys.length);
		expect(countOf(game.tokens)).toBe(
			game.cards.reduce((sum, { character }) => sum + character.reminders.length, 0)
		);
	});
});

describe('pieceFiles', () => {
	it('says what it is and how many, as The Game Crafter reads it', () => {
		expect(pieceFiles([{ name: 'Elf', copies: 3 }], 'face')).toEqual([['Elf[face,3].png']]);
	});

	it('numbers a file for each copy otherwise', () => {
		const pieces = [
			{ name: 'Elf', copies: 2 },
			{ name: 'Orc', copies: 1 }
		];
		expect(pieceFiles(pieces)).toEqual([['01 Elf.png', '02 Elf.png'], ['03 Orc.png']]);
	});

	it('never gives two pieces one name, or a name a computer refuses', () => {
		const names = ['Who?', 'who', 'A/B: [x,2]', '...', 'Élan'].map((name) => ({ name, copies: 1 }));
		expect(pieceFiles(names, 'face').flat()).toEqual([
			'Who[face,1].png',
			'who 2[face,1].png',
			'A B x 2[face,1].png',
			'Card[face,1].png',
			'Élan[face,1].png'
		]);
	});
});

describe('pageGrid', () => {
	it.each([
		['Letter', LETTER],
		['A4', A4]
	])('puts nine poker cards on %s paper, inside what a printer reaches', (_, paper) => {
		const { places } = pageGrid(paper, CARD_SIZES.poker);
		expect(places).toHaveLength(9);
		expect(places[0].x).toBeGreaterThanOrEqual(0.25);
		expect(places[0].y).toBeGreaterThanOrEqual(0.25);
		expect(places[8].x + 2.5).toBeLessThanOrEqual(paper[0] - 0.25);
		expect(places[8].y + 3.5).toBeLessThanOrEqual(paper[1] - 0.25);
	});

	it('leaves room to cut round each token', () => {
		const { places } = pageGrid(LETTER, TOKEN_SIZE, TOKEN_GAP);
		expect(places[1].x - places[0].x).toBeCloseTo(1 + TOKEN_GAP);
	});
});

describe('pages', () => {
	it('splits a list into pages', () => {
		expect(inPages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
		expect(inPages([], 2)).toEqual([]);
	});

	it('moves a heading to the page its words are on', () => {
		const blocks = [{ height: 6 }, { height: 2, heading: true }, { height: 5 }, { height: 20 }];
		expect(textPages(blocks, 10)).toEqual([[0], [1, 2], [3]]);
	});
});
