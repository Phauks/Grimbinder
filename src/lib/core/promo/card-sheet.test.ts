import { expect, it } from 'vitest';
import { cardPages, cardSheet } from './card-sheet.ts';

const LETTER = [215.9, 279.4] as const;
const A4 = [210, 297] as const;

it('puts as many whole cards on a page as fit inside its edge', () => {
	for (const paper of [LETTER, A4]) {
		expect(cardSheet('card', paper)).toEqual({ columns: 2, rows: 5, perPage: 10 });
		expect(cardSheet('postcard', paper)).toMatchObject({ columns: 1, rows: 2 });
		expect(cardSheet('sticker', paper)).toMatchObject({ columns: 3, rows: 4 });
	}
});

it('fills one page after another', () => {
	const pages = cardPages([...Array(23).keys()], cardSheet('card', A4));
	expect(pages.map((page) => page.length)).toEqual([10, 10, 3]);
	expect(cardPages([], cardSheet('card', A4))).toEqual([]);
});
