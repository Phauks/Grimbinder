/** What a trick-taking game's cards are called and printed in, from its file. */
import { rankOf, suitOf, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import { PLAYING_CARD } from '#lib/core/open-table/piece-colours.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

type Deck = Pick<TrickRules, 'deck'>;

/** Keeps ♥ and its like as the printed symbol, in the card's ink, never an emoji of its own. */
const PRINTED = '\uFE0E';
const SYMBOLS = /^[♠♣♥♦♤♧♡♢★☆●○■□▲△◆◇]$/u;

export const suitBy = ({ deck }: Deck, id: string) => deck.suits.find((suit) => suit.id === id);

export function suitIcon(rules: Deck, id: string): string {
	const icon = suitBy(rules, id)?.icon ?? '';
	return SYMBOLS.test(icon) ? icon + PRINTED : icon;
}

/** “♥ Hearts”. */
export const suitName = (rules: Deck, id: string): string =>
	`${suitIcon(rules, id)} ${suitBy(rules, id)?.many ?? id}`;

/** A rank as its cards show it: “Q”, “7”. */
export const rankName = ({ deck }: Deck, rank: number): string => deck.names?.[rank] ?? `${rank}`;

export const cardRank = (rules: Deck, card: string): string => rankName(rules, rankOf(card));

/** “Q of Hearts”, as a screen reader says it. */
export const cardName = (rules: Deck, card: string): string =>
	t('trick-games.card', {
		rank: cardRank(rules, card),
		suit: suitBy(rules, suitOf(card))?.many ?? suitOf(card)
	});

/** What a card is printed in. */
export const cardInk = (rules: Deck, card: string): string =>
	PLAYING_CARD[suitBy(rules, suitOf(card))?.colour ?? 'black'];
