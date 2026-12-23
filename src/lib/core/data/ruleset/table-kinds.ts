/**
 * The kinds of game the app runs itself, each with parts of its own beside the ones every game
 * has: which kind a game's parts make it, and what reads a file of each. The parts say it, so no
 * file names its kind.
 */
import { isObject, type Issues } from '#lib/core/data/validate.ts';
import { readElection, readElectionParts, type ElectionRules } from './read-election.ts';
import { readNight, readNightParts, type NightRules } from './read-night.ts';
import { readWord, readWordParts, type WordRules } from './read-word.ts';

/** A game the app runs itself, whichever kind: its header and every part. */
export type TableRules = ElectionRules | NightRules | WordRules;

interface KindReader {
	/** Its parts, read under `path`. */
	parts(raw: unknown, path: string, issues: Issues): object | undefined;
	/** Its header and parts, as a room is sent them. */
	rules(raw: unknown): { ok: true; rules: TableRules } | { ok: false; issues: readonly string[] };
}

export const TABLE_READERS = {
	election: { parts: readElectionParts, rules: readElection },
	'one-night': { parts: readNightParts, rules: readNight },
	word: { parts: readWordParts, rules: readWord }
} as const satisfies Record<string, KindReader>;

export type TableKindId = keyof typeof TABLE_READERS;

/**
 * The kind of game these parts are written for, or none for one played on the board. A game
 * missing a part is still known by its others, so its reader can say what is missing.
 */
export function tableKindOf(parts: unknown): TableKindId | undefined {
	if (!isObject(parts)) return undefined;
	const { election, word, clues, vote, night } = parts;
	if (election !== undefined) return 'election';
	if (word !== undefined || clues !== undefined) return 'word';
	const oneNight = isObject(night) && ('cards' in night || 'dice' in night);
	return vote !== undefined || oneNight ? 'one-night' : undefined;
}
