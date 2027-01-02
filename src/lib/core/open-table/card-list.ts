/**
 * Every different card of a table opened from a file, for anyone at it to read (Trevor,
 * 2027-01-01: "all cards that a player can have access to"). It is made once, as the table is
 * opened, and in the order of the cards' names, so neither it nor a later look at it says where a
 * card is, how many there are, or which one has left the table.
 */
import type { OwnPiece, Piece, PieceFace, PieceSides } from './pieces.ts';

export interface ListedCard extends OwnPiece {
	/** The deck it came in, when that has a name. */
	deck?: string;
}

export interface CardGroup {
	deck?: string;
	cards: ListedCard[];
}

/**
 * `none` for a table with no cards from a file; `hidden` while the host keeps the list closed;
 * else which list it is, so a device that has it needn't load it again.
 */
export type CardsState = 'none' | 'hidden' | { list: string };

/** How many are stored, and sent, at once. */
export const CARDS_AT_ONCE = 400;

/** One that is still to come has the same place in the list. */
const pictureKey = ({ picture, waits }: PieceFace): string => {
	const shown = picture ?? waits;
	return shown ? `${shown.file} ${shown.square?.at ?? 0}` : '';
};
const keyOf = (face: PieceFace): string => `${face.words ?? ''}\n${pictureKey(face)}`;

const inOrder = (a: string | undefined, b: string | undefined): number =>
	a === b ? 0 : a === undefined ? 1 : b === undefined ? -1 : a < b ? -1 : 1;

/** The cards to list from these pieces, those of one deck together and the rest last. */
export function cardList(pieces: readonly Piece[]): ListedCard[] {
	const piles = pieces
		.flatMap((piece) => [piece, ...(piece.inside ?? [])])
		.filter(({ shape }) => shape === 'card');
	// A card lying loose has its deck's back, though not its name.
	const decks = new Map<string, string>();
	for (const { back } of piles.flatMap(({ pile }) => pile))
		if (back.words && pictureKey(back)) decks.set(pictureKey(back), back.words);
	const deckOf = ({ back }: PieceSides) => back.words ?? decks.get(pictureKey(back));

	const found = new Map<string, Omit<ListedCard, 'id'>>();
	for (const { pile, size } of piles)
		for (const sides of pile) {
			const { front } = sides;
			const key = keyOf(front);
			const deck = deckOf(sides);
			// With neither there is nothing on it to read.
			if ((!front.words && !pictureKey(front)) || found.get(key)?.deck) continue;
			found.set(key, {
				shape: 'card',
				face: front,
				...(size ? { size } : {}),
				...(deck ? { deck } : {})
			});
		}
	return [...found]
		.sort(
			([aKey, a], [bKey, b]) =>
				inOrder(a.deck, b.deck) || inOrder(a.face.words, b.face.words) || inOrder(aKey, bKey)
		)
		.map(([, card], at) => ({ ...card, id: `card-${at}` }));
}

/** Those whose name or notes have every one of these words, by deck. */
export function groupedCards(cards: readonly ListedCard[], find = ''): CardGroup[] {
	const wanted = find.toLowerCase().split(/\s+/).filter(Boolean);
	const groups: CardGroup[] = [];
	for (const card of cards) {
		const words = `${card.face.words ?? ''} ${card.face.about ?? ''}`.toLowerCase();
		if (!wanted.every((word) => words.includes(word))) continue;
		if (groups.at(-1)?.deck !== card.deck || !groups.length)
			groups.push({ ...(card.deck ? { deck: card.deck } : {}), cards: [] });
		groups.at(-1)!.cards.push(card);
	}
	return groups;
}
