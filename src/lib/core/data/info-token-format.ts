/**
 * What an info token card is, whoever made it: its text, the section it is in and what it asks
 * for. Kept apart from the built-in cards (`info-tokens.ts`), whose words are the main game's, so
 * a game's file can be read with its cards before any game is.
 */
import type { FontId } from './fonts.ts';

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
	/** The font its maker chose for its words; the reader's own font wins (Trevor, 2026-12-22). */
	font?: FontId;
}

/**
 * What a built-in card does, the section it is listed in (Trevor, 2026-12-16): asks the
 * player something, tells them to do something, or tells them something.
 */
export type InfoTokenGroup = 'questions' | 'actions' | 'info';

/** The order the sections are listed in, as Trevor named them (2026-12-16). */
export const INFO_TOKEN_GROUPS: readonly InfoTokenGroup[] = ['questions', 'actions', 'info'];

/** The most characters a card can ask for: the Demon's three bluffs, with room to spare. */
export const MAX_ASKED_CHARACTERS = 6;
