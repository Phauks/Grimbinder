/**
 * Info token sets (Trevor, 2026-12-18: info tokens become Workshop items): a named set of info
 * token cards for one game, which a Storyteller adds to their Library and ticks under Card sets
 * on the Info tokens page. Several sets may be in play at once (Trevor, 2026-12-18: "botc has
 * default cards, but you can also add custom ones"); their cards join the game's own in the
 * Questions, Actions and Info sections.
 *
 * The file is plain JSON, so anyone can write one by hand:
 *
 *     { "kind": "info-tokens", "format": 1, "id": "table-cards", "name": "Table cards",
 *       "game": "botc",
 *       "cards": [{ "id": "sure", "text": "Are you sure?", "group": "questions" },
 *                 { "id": "pick", "text": "Pick one", "group": "actions",
 *                   "asks": { "value": { "kind": "choices", "options": ["Red", "Blue"] } } }] }
 *
 * A card holds only words and what it asks for (`info-token-cards.ts`): data, never code.
 */
import { isObject } from './validate.ts';
import {
	cardFile,
	MAX_SET_CARDS,
	readCard,
	type MadeCard,
	type SetCard
} from './info-token-cards.ts';
import { STANDARD_INFO_TOKENS, standardInfoTokens, type StandardInfoToken } from './info-tokens.ts';
import { BOTC } from './ruleset/botc.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import { libraryGame } from './ruleset/moved-games.ts';

export { MAX_SET_CARDS, type SetCard };

export const INFO_TOKEN_SET_KIND = 'info-tokens';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const INFO_TOKEN_SET_FORMAT = 1;
export const MAX_SET_NAME = 60;
export const MAX_SET_AUTHOR = 60;
export const MAX_SET_ABOUT = 2000;
/** A set id: lower-case letters, digits and hyphens. */
const SET_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
/** A game's id, as rulesets and game files write it, or a Workshop game's item id. */
const GAME_ID = /^[a-z0-9-]{1,60}$/;

export interface InfoTokenSet {
	kind: typeof INFO_TOKEN_SET_KIND;
	format: typeof INFO_TOKEN_SET_FORMAT;
	id: string;
	name: string;
	/** The game the cards are worded for. */
	game: string;
	author?: string;
	about?: string;
	cards: SetCard[];
}

/** Why a file isn't a set this app can use. */
export type InfoTokenSetProblem =
	| 'not-a-set'
	| 'other-format'
	| 'no-id'
	| 'no-name'
	| 'no-game'
	| 'too-long'
	| 'no-cards'
	| 'too-many'
	| 'bad-card';

export type InfoTokenSetRead =
	{ ok: true; set: InfoTokenSet } | { ok: false; problem: InfoTokenSetProblem; where?: string };

/** Whether parsed JSON says it is an info token set (of any format), so Add can route it here. */
export function isInfoTokenSetFile(json: unknown): boolean {
	return isObject(json) && json.kind === INFO_TOKEN_SET_KIND;
}

const failed = (problem: InfoTokenSetProblem, where?: string): InfoTokenSetRead => ({
	ok: false,
	problem,
	...(where === undefined ? {} : { where })
});

/** Optional text of at most `max` characters: undefined when absent or blank, false when wrong. */
function optionalText(value: unknown, max: number): string | undefined | false {
	if (value === undefined) return undefined;
	if (typeof value !== 'string' || value.length > max) return false;
	return value.trim() || undefined;
}

/** Reads a set file, checking every part; the first problem when it can't be used. */
export function readInfoTokenSet(json: unknown): InfoTokenSetRead {
	if (!isInfoTokenSetFile(json) || !isObject(json)) return failed('not-a-set');
	if (json.format !== INFO_TOKEN_SET_FORMAT) return failed('other-format');
	const { id, name, game, author, about, cards } = json;
	if (typeof id !== 'string' || !SET_ID.test(id)) return failed('no-id');
	if (typeof name !== 'string' || !name.trim()) return failed('no-name');
	if (name.length > MAX_SET_NAME) return failed('too-long', 'name');
	if (typeof game !== 'string' || !GAME_ID.test(game)) return failed('no-game');
	const by = optionalText(author, MAX_SET_AUTHOR);
	if (by === false) return failed('too-long', 'author');
	const what = optionalText(about, MAX_SET_ABOUT);
	if (what === false) return failed('too-long', 'about');
	if (!Array.isArray(cards) || cards.length === 0) return failed('no-cards');
	if (cards.length > MAX_SET_CARDS) return failed('too-many');

	const read: SetCard[] = [];
	for (const [index, raw] of cards.entries()) {
		const card = readCard(raw);
		// Every card is listed in a section, and its id is its own within the set.
		if (!card?.group || read.some((c) => c.id === card.id)) {
			return failed('bad-card', String(index + 1));
		}
		read.push(card as SetCard);
	}
	return {
		ok: true,
		set: {
			kind: INFO_TOKEN_SET_KIND,
			format: INFO_TOKEN_SET_FORMAT,
			id,
			name: name.trim(),
			game,
			...(by ? { author: by } : {}),
			...(what ? { about: what } : {}),
			cards: read
		}
	};
}

/** The file for a set, as Add reads it back: only the parts it has. */
export function infoTokenSetFile(set: InfoTokenSet): Record<string, unknown> {
	return {
		kind: INFO_TOKEN_SET_KIND,
		format: INFO_TOKEN_SET_FORMAT,
		id: set.id,
		name: set.name,
		game: set.game,
		...(set.author ? { author: set.author } : {}),
		...(set.about ? { about: set.about } : {}),
		cards: set.cards.map(cardFile)
	};
}

/** Whether a character's rules show one of the app's own cards, such as "You are". */
function showsBuiltIn({ rules }: Readonly<Record<string, unknown>>): boolean {
	const cards = isObject(rules) ? rules.infoTokenCharacters : undefined;
	return isObject(cards) && STANDARD_INFO_TOKENS.some(({ id }) => id in cards);
}

/**
 * The cards a game has built in, in its own words: the app's own (`info-tokens.ts`), for Blood
 * on the Clocktower, the main game and a Library game whose characters show any of them. That
 * game brings its characters' own cards itself. Every other game's cards come from sets.
 */
export function builtInInfoTokens(game: string): readonly StandardInfoToken[] {
	const bundled = [BOTC, MAIN_GAME].find((r) => r.id === game);
	if (bundled) return standardInfoTokens(bundled);
	const library = libraryGame(game);
	if (!library?.characters.some(showsBuiltIn)) return [];
	return standardInfoTokens(library.ruleset).filter((card) => !card.characterId);
}

/**
 * A Storyteller's own cards for `game` as a set they can share: each card keeps its section,
 * or is listed under Info when it has none.
 */
export function setOfOwnCards(
	game: string,
	name: string,
	cards: readonly MadeCard[]
): InfoTokenSet {
	return {
		kind: INFO_TOKEN_SET_KIND,
		format: INFO_TOKEN_SET_FORMAT,
		id: `own-${game}`.slice(0, 60),
		name: name.slice(0, MAX_SET_NAME),
		game,
		cards: cards.slice(0, MAX_SET_CARDS).map((card) => ({ ...card, group: card.group ?? 'info' }))
	};
}
