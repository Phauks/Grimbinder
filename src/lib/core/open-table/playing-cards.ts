/** A deck of 52 playing cards for the open table, their words the rank and the suit. */
import { PLAYING_CARD } from './piece-colours.ts';
import type { PieceSides } from './pieces.ts';

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = [
	{ suit: '♠', ink: PLAYING_CARD.black },
	{ suit: '♥', ink: PLAYING_CARD.red },
	{ suit: '♣', ink: PLAYING_CARD.black },
	{ suit: '♦', ink: PLAYING_CARD.red }
];

/** One of them, by its words, such as `10♥`. */
export const playingCard = (words: string): PieceSides => ({
	front: {
		words,
		colour: PLAYING_CARD.card,
		ink: SUITS.find(({ suit }) => words.endsWith(suit))?.ink ?? PLAYING_CARD.black
	},
	back: {}
});

export const playingCards = (): PieceSides[] =>
	SUITS.flatMap(({ suit }) => RANKS.map((rank) => playingCard(rank + suit)));
