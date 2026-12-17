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
/**
 * What the Storyteller fills in each time a card is shown (Trevor, 2026-10-18): words, a
 * number, or one of a set list of answers.
 */
export type InfoTokenValue =
	| { kind: 'text' }
	| { kind: 'number'; min?: number; max?: number }
	| { kind: 'choices'; options: readonly string[] };

/**
 * What a card asks for when shown, beyond the Storyteller pointing at a player. Shown on
 * its tile before it is tapped, and set per card on the Storyteller's own (Trevor, 2026-10-18).
 */
export interface InfoTokenAsks {
	/** Up to this many characters are shown with it (at least one). */
	characters?: number;
	/** Always exactly `characters`, never fewer: the Demon's three bluffs. */
	exactly?: true;
	/**
	 * A range's lowest, when above 1: from this many up to `characters` (Trevor, 2026-10-18:
	 * a count is exact or a range). Never set with `exactly`.
	 */
	fewest?: number;
	/**
	 * The characters are ones not in play: the picker offers the Good / All filter and
	 * Random, and never picks one in play (the Demon's bluffs).
	 */
	notInPlay?: true;
	value?: InfoTokenValue;
}

export interface InfoToken {
	id: string;
	text: string;
	/** Built in (cannot be deleted, only hidden) or made by the Storyteller. */
	source: 'standard' | 'custom';
	/** What it asks for when shown; nothing when absent. */
	asks?: InfoTokenAsks;
	/** Only what was filled in is shown, without the card's own words (Yes/No). */
	answerOnly?: true;
	/**
	 * The one character it belongs to: listed under Character-Specific with that character,
	 * not in the Questions, Actions and Info sections (Trevor, 2026-11-05: the Harlot's question).
	 */
	characterId?: string;
	/** Each typed line kept whole when shown, not wrapped to fill the card (a quick card). */
	nowrap?: true;
}

/**
 * What a built-in card does, the section it is listed in (Trevor, 2026-12-16): asks the
 * player something, tells them to do something, or tells them something.
 */
export type InfoTokenGroup = 'questions' | 'actions' | 'info';

/** The order the sections are listed in, as Trevor named them (2026-12-16). */
export const INFO_TOKEN_GROUPS: readonly InfoTokenGroup[] = ['questions', 'actions', 'info'];

/** A built-in card, always in one of the sections. */
export interface StandardInfoToken extends InfoToken {
	source: 'standard';
	group: InfoTokenGroup;
}

/** The most characters a card can ask for: the Demon's three bluffs, with room to spare. */
export const MAX_ASKED_CHARACTERS = 6;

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

export const STANDARD_INFO_TOKENS: readonly StandardInfoToken[] = [
	{ id: 'this-is-the-demon', text: 'This is the Demon', source: 'standard', group: 'info' },
	{
		id: 'these-are-your-minions',
		text: 'These are your Minions',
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
	{
		id: 'did-you-nominate',
		text: 'Did you nominate today?',
		source: 'standard',
		group: 'questions'
	},
	{ id: 'did-you-vote', text: 'Did you vote today?', source: 'standard', group: 'questions' },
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
	// True or False, chosen when shown, like Yes/No (Trevor, 2026-10-18).
	{
		id: 'true-false',
		text: 'True/False',
		source: 'standard',
		group: 'info',
		asks: { value: { kind: 'choices', options: ['True', 'False'] } },
		answerOnly: true
	},
	{
		id: 'what-are-you-bluffing',
		text: 'What are you bluffing?',
		source: 'standard',
		group: 'questions'
	},
	{ id: 'use-your-ability', text: 'Use your ability?', source: 'standard', group: 'questions' },
	// Asks the player to choose; nothing is filled in (Trevor, 2026-10-18).
	{ id: 'select-a-player', text: 'Select a player', source: 'standard', group: 'actions' },
	{ id: 'select-a-character', text: 'Select a character', source: 'standard', group: 'actions' },
	{ id: 'choose-again', text: 'Please choose again', source: 'standard', group: 'actions' },
	// Trevor's wording (2026-10-25).
	{ id: 'are-you-sure', text: 'Are you sure?', source: 'standard', group: 'questions' },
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

/** A card's words for matching: case, spaces and a closing "?" or "." don't count. */
export const cardWords = (text: string) =>
	text
		.toLowerCase()
		.replace(/[?.!]+$/, '')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * The info tokens a character's night text names, in the order it names them, each once.
 * TPI's night text marks tokens as `*WORD*` (botc-release roles.json), info tokens among
 * them: the Snake Charmer's "Show the *YOU ARE* & Demon tokens". The night step offers
 * these ready to show (Trevor, 2026-10-19).
 */
export function infoTokensNamedIn(text: string | undefined): InfoToken[] {
	if (!text) return [];
	const found: InfoToken[] = [];
	for (const match of text.matchAll(/\*([^*]+)\*/g)) {
		const words = cardWords(match[1]);
		const token = STANDARD_INFO_TOKENS.find((t) => cardWords(t.text) === words);
		if (token && !found.includes(token)) found.push(token);
	}
	return found;
}
