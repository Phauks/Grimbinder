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

export const playingCards = (): PieceSides[] =>
	SUITS.flatMap(({ suit, ink }) =>
		RANKS.map((rank) => ({
			front: { words: `${rank}${suit}`, colour: PLAYING_CARD.card, ink },
			back: {}
		}))
	);
