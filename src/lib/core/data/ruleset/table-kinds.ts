/**
 * The kinds of game the app runs itself, each with parts of its own beside the ones every game
 * has: which kind a game's parts make it, and what reads a file of each. The parts say it, so no
 * file names its kind.
 */
import { isObject, type Issues } from '#lib/core/data/validate.ts';
import { readAsk, readAskParts, type AskRules } from './read-ask.ts';
import { readBluff, readBluffParts, type BluffRules } from './read-bluff.ts';
import { readElection, readElectionParts, type ElectionRules } from './read-election.ts';
import { readNight, readNightParts, type NightRules } from './read-night.ts';
import { readPlace, readPlaceParts, type PlaceRules } from './read-place.ts';
import { readQuick, readQuickParts, type QuickRules } from './read-quick.ts';
import { readRooms, readRoomsParts, type RoomsRules } from './read-rooms.ts';
import { readTrick, readTrickParts, type TrickRules } from './read-trick.ts';
import { readWord, readWordParts, type WordRules } from './read-word.ts';

/** A game the app runs itself, whichever kind: its header and every part. */
export type TableRules =
	| ElectionRules
	| NightRules
	| WordRules
	| AskRules
	| PlaceRules
	| BluffRules
	| QuickRules
	| RoomsRules
	| TrickRules;

interface KindReader {
	/** Its parts, read under `path`. */
	parts(raw: unknown, path: string, issues: Issues): object | undefined;
	/** Its header and parts, as a room is sent them. */
	rules(raw: unknown): { ok: true; rules: TableRules } | { ok: false; issues: readonly string[] };
}

export const TABLE_READERS = {
	election: { parts: readElectionParts, rules: readElection },
	'one-night': { parts: readNightParts, rules: readNight },
	word: { parts: readWordParts, rules: readWord },
	ask: { parts: readAskParts, rules: readAsk },
	place: { parts: readPlaceParts, rules: readPlace },
	bluff: { parts: readBluffParts, rules: readBluff },
	quick: { parts: readQuickParts, rules: readQuick },
	rooms: { parts: readRoomsParts, rules: readRooms },
	trick: { parts: readTrickParts, rules: readTrick }
} as const satisfies Record<string, KindReader>;

export type TableKindId = keyof typeof TABLE_READERS;

/**
 * The kind of game these parts are written for, or none for one played on the board. A game
 * missing a part is still known by its others, so its reader can say what is missing.
 */
export function tableKindOf(parts: unknown): TableKindId | undefined {
	if (!isObject(parts)) return undefined;
	const { election, word, clues, places, accusations, questions, ending, vote, night } = parts;
	const { answers, words, turns, rooms, deck, lead } = parts;
	if (election !== undefined) return 'election';
	// A game of places asks questions as well, and a game of questions has a word, so each one's
	// own parts are looked for first.
	if (places !== undefined || accusations !== undefined) return 'place';
	if (questions !== undefined || ending !== undefined) return 'ask';
	if (word !== undefined || clues !== undefined) return 'word';
	const oneNight = isObject(night) && ('cards' in night || 'dice' in night);
	if (vote !== undefined || oneNight) return 'one-night';
	if (rooms !== undefined) return 'rooms';
	if (answers !== undefined) return 'bluff';
	if (deck !== undefined || lead !== undefined) return 'trick';
	return words !== undefined || turns !== undefined ? 'quick' : undefined;
}
