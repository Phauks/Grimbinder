/**
 * Info tokens: the rectangular cards the Storyteller shows players at night ("This is the
 * Demon" and so on). They belong to the game, not to any character (Trevor, 2026-10-15): a card
 * only one character shows is its game's own (`Ruleset.infoTokens`).
 */
import { MAIN_GAME } from './ruleset/main-game.ts';
import { inTypeWords } from './ruleset/type-text.ts';
import type { InfoToken, InfoTokenGroup } from './info-token-format.ts';
import type { Ruleset } from './ruleset/types.ts';

export * from './info-token-format.ts';

/** A built-in card, always in one of the sections. */
export interface StandardInfoToken extends InfoToken {
	source: 'standard';
	group: InfoTokenGroup;
}

/**
 * A number instead of fingers, chosen when shown (Trevor's own card and wording, 2026-10-18):
 * the card a step that gives a number shows, unless its character has its own.
 */
export const NUMBER_INFO_TOKEN: StandardInfoToken = {
	id: 'number',
	text: 'Your number is',
	source: 'standard',
	group: 'info',
	asks: { value: { kind: 'number', min: 0 } }
};

/**
 * The cards a game's rules and night text name. Any other card (did you vote, are you sure)
 * comes from an info token set (Trevor, 2026-12-18: info tokens become Workshop items).
 */
const CARDS: readonly StandardInfoToken[] = [
	{ id: 'this-is-the-demon', text: 'This is the {demon_one}', source: 'standard', group: 'info' },
	{
		id: 'these-are-your-minions',
		text: 'These are your {minion_many}',
		source: 'standard',
		group: 'info'
	},
	// Always three bluffs.
	{
		id: 'not-in-play',
		text: 'These characters are not in play',
		source: 'standard',
		group: 'info',
		asks: { characters: 3, exactly: true, notInPlay: true }
	},
	{ id: 'you-are', text: 'You are', source: 'standard', group: 'info', asks: { characters: 1 } },
	// May name several, such as one good and one evil (Trevor, 2026-10-16).
	{
		id: 'this-player-is',
		text: 'This player is',
		source: 'standard',
		group: 'info',
		asks: { characters: 3 }
	},
	{
		id: 'selected-you',
		text: 'This character selected you',
		source: 'standard',
		group: 'info',
		asks: { characters: 1 }
	},
	// Trevor's own additions and wording (2026-10-18).
	NUMBER_INFO_TOKEN,
	// Yes or No, chosen when shown (Trevor, 2026-10-18).
	{
		id: 'yes-no',
		text: 'Yes/No',
		source: 'standard',
		group: 'info',
		asks: { value: { kind: 'choices', options: ['Yes', 'No'] } },
		answerOnly: true
	},
	// The character whose token a player is woken to see (`shownTo`). Trevor's own card
	// (2026-11-19: picked a card over the token alone).
	{
		id: 'in-play',
		text: 'This character is in play',
		source: 'standard',
		group: 'info',
		asks: { characters: 1 }
	}
];

const inWords = new WeakMap<Ruleset, readonly StandardInfoToken[]>();

/** The built-in cards with the types named in the game's own words ("This is the Demon"). */
export function standardInfoTokens(ruleset: Ruleset): readonly StandardInfoToken[] {
	let cards = inWords.get(ruleset);
	if (!cards) {
		cards = CARDS.map((card) => {
			const text = inTypeWords(card.text, ruleset);
			return text === card.text ? card : { ...card, text };
		});
		inWords.set(ruleset, cards);
	}
	return cards;
}

/** The built-in cards in the main game's words. */
export const STANDARD_INFO_TOKENS: readonly StandardInfoToken[] = standardInfoTokens(MAIN_GAME);

/** What a rule writes before the id of a card its own game holds (`Ruleset.infoTokens`). */
export const GAME_CARD = 'game:';

/** The card a rule names for `ruleset`: a built-in one, or with `game:` one of the game's own. */
export function infoTokenOf(name: string, ruleset: Ruleset): InfoToken | undefined {
	if (!name.startsWith(GAME_CARD)) return standardInfoTokens(ruleset).find((t) => t.id === name);
	const id = name.slice(GAME_CARD.length);
	return ruleset.infoTokens?.find((t) => t.id === id);
}

/** What a rule calls `token`. */
export const infoTokenName = ({ id, source }: InfoToken) =>
	source === 'custom' ? GAME_CARD + id : id;

/** A card's words for matching: case, spaces and a closing "?" or "." don't count. */
export const cardWords = (text: string) =>
	text
		.toLowerCase()
		.replace(/[?.!]+$/, '')
		.replace(/\s+/g, ' ')
		.trim();

/** The built-in cards' words with each type's id, as night text for any game may write them. */
const GENERIC_IDS: ReadonlyMap<string, string> = new Map(
	CARDS.map((card) => [
		cardWords(
			card.text.replace(/\{(\w+)_(one|many)\}/g, (_, type, n) => (n === 'many' ? `${type}s` : type))
		),
		card.id
	])
);

/**
 * The info tokens a character's night text names, in the order it names them, each once: the
 * built-in ones and the game's own. Night text marks tokens as `*WORD*` ("Show the *YOU ARE*
 * card"), in the game's words for its types or by their ids ("*THIS IS THE DEMON*"). The night
 * step offers these ready to show (Trevor, 2026-10-19).
 */
export function infoTokensNamedIn(
	text: string | undefined,
	ruleset: Ruleset = MAIN_GAME
): InfoToken[] {
	if (!text) return [];
	const found: InfoToken[] = [];
	const cards: readonly InfoToken[] = [
		...standardInfoTokens(ruleset),
		...(ruleset.infoTokens ?? [])
	];
	for (const match of text.matchAll(/\*([^*]+)\*/g)) {
		const words = cardWords(match[1]);
		const token =
			cards.find((t) => cardWords(t.text) === words) ??
			cards.find((t) => t.id === GENERIC_IDS.get(words));
		if (token && !found.includes(token)) found.push(token);
	}
	return found;
}
