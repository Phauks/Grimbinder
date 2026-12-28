/** How a code's cards lie on the paper they are printed on, in millimetres. */
import type { CardSize } from './promo.ts';

/** Width and height: a US business card, a 6 by 4 inch postcard and a 2.5 inch square. */
export const CARD_MM: Readonly<Record<CardSize, readonly [number, number]>> = {
	card: [88.9, 50.8],
	postcard: [152.4, 101.6],
	sticker: [63.5, 63.5]
};

/** The edge most printers can't print on. */
const EDGE_MM = 6;

export interface CardSheet {
	columns: number;
	rows: number;
	perPage: number;
}

export function cardSheet(size: CardSize, [width, height]: readonly [number, number]): CardSheet {
	const [cardWidth, cardHeight] = CARD_MM[size];
	const columns = Math.floor((width - 2 * EDGE_MM) / cardWidth);
	const rows = Math.floor((height - 2 * EDGE_MM) / cardHeight);
	return { columns, rows, perPage: columns * rows };
}

/** `cards`, a page at a time. */
export const cardPages = <T>(cards: readonly T[], { perPage }: CardSheet): T[][] =>
	Array.from({ length: Math.ceil(cards.length / perPage) }, (_, page) =>
		cards.slice(page * perPage, (page + 1) * perPage)
	);
