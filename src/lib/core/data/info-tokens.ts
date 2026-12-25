/**
 * Info tokens: the rectangular cards the Storyteller shows players at night ("This is the
 * Demon" and so on). They belong to the game, not to any character (Trevor, 2026-10-15),
 * except a card only one character shows, listed with it (the Harlot's and the Cerenovus's,
 * Trevor 2026-11-05).
 *
 * Sources: the wiki Glossary names them "Info tokens" with "This is the Demon" as its
 * example (https://wiki.bloodontheclocktower.com/Glossary); the rulebook names "This is
 * the Demon", "These characters are not in play" and "You are". The remaining entries are
 * the cards Storytellers commonly use; Trevor reviews the list.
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
 * The cards Blood on the Clocktower's rules and night text name, which stay with the game. The
 * table's other cards (did you vote, select a player, are you sure) are an info token set
 * (Trevor, 2026-12-18: info tokens become Workshop items; Wildheart's "Clocktower table cards").
 */
const CARDS: readonly StandardInfoToken[] = [
	{ id: 'this-is-the-demon', text: 'This is the {demon_one}', source: 'standard', group: 'info' },
	{
		id: 'these-are-your-minions',
		text: 'These are your {minion_many}',
		source: 'standard',
		group: 'info'
	},
	// Always the Demon's three bluffs, as are the Minions' with a Snitch in play
	// (https://wiki.bloodontheclocktower.com/Glossary, https://wiki.bloodontheclocktower.com/Snitch).
	{
		id: 'not-in-play',
		text: 'These characters are not in play',
		source: 'standard',
		group: 'info',
		asks: { characters: 3, exactly: true, notInPlay: true }
	},
	{ id: 'you-are', text: 'You are', source: 'standard', group: 'info', asks: { characters: 1 } },
	// May name several, such as the Dreamer's good and evil pair (Trevor, 2026-10-16).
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
	// The character whose token a player is woken to see (`shownTo`): the Damsel at Minion info
	// ("All Minions know a Damsel is in play", https://wiki.bloodontheclocktower.com/Damsel) and
	// the Widow's Know player (https://wiki.bloodontheclocktower.com/Widow). Trevor's own card
	// (2026-11-19: picked a card over the token alone); TPI only says to show the token.
	{
		id: 'in-play',
		text: 'This character is in play',
		source: 'standard',
		group: 'info',
		asks: { characters: 1 }
	},
	// Asked of the player the Harlot chose; with a yes, the Harlot learns their character
	// (Trevor's wording, 2026-11-02; https://wiki.bloodontheclocktower.com/Harlot). The
	// Harlot's own card, so Character-Specific (Trevor, 2026-11-05).
	{
		id: 'sleep-with-harlot',
		text: 'Sleep with the Harlot?',
		source: 'standard',
		group: 'questions',
		characterId: 'harlot'
	},
	// The character a player must be mad about, after "This character selected you" for the
	// Cerenovus (Trevor's wording, 2026-11-01; https://wiki.bloodontheclocktower.com/Cerenovus).
	// Only the Cerenovus shows it, so it is the Cerenovus's own card (Trevor, 2026-11-05).
	{
		id: 'mad-as',
		text: 'You are mad as',
		source: 'standard',
		group: 'info',
		asks: { characters: 1 },
		characterId: 'cerenovus'
	},
	// The number each Duchess visitor learns, for the finger signal: "show them fingers (0, 1,
	// 2, or 3)" (https://wiki.bloodontheclocktower.com/Duchess). Trevor's ask (2026-12-16);
	// the words are ours, as TPI only says to give a finger signal.
	{
		id: 'evil-visitors',
		text: 'Evil visitors',
		source: 'standard',
		group: 'info',
		asks: { value: { kind: 'number', min: 0, max: 3 } },
		characterId: 'duchess'
	},
	// Which of its two effects the Barista gave, after "This character selected you": "They
	// learn which" (https://wiki.bloodontheclocktower.com/Barista; TPI gives a finger signal).
	// Trevor's ask (2026-12-17); the words are the ability's own, said to the player.
	{
		id: 'barista-sober',
		text: 'You are sober, healthy & get true info',
		source: 'standard',
		group: 'info',
		characterId: 'barista'
	},
	{
		id: 'barista-twice',
		text: 'Your ability works twice',
		source: 'standard',
		group: 'info',
		characterId: 'barista'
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

/**
 * The info tokens a character's night text names, in the order it names them, each once: the
 * built-in ones and the game's own.
 * TPI's night text marks tokens as `*WORD*` (botc-release roles.json), info tokens among
 * them: the Snake Charmer's "Show the *YOU ARE* & Demon tokens". The night step offers
 * these ready to show (Trevor, 2026-10-19).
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
		const token = cards.find((t) => cardWords(t.text) === words);
		if (token && !found.includes(token)) found.push(token);
	}
	return found;
}
