/**
 * What a game has, worked out from its own parts, so no screen every game shares offers what only
 * some games use (Trevor, 2027-01-02: "nomination related stuff only relates to social deduction,
 * not to TTS games"). A shared tab, picker, call choice or setting asks this list; a game with no
 * entry for a feature still plays it by hand, with tokens and notes.
 */
import type { TableRules } from './table-kinds.ts';
import { hasNights } from './round-names.ts';
import type { Ruleset } from './types.ts';

export type GameFeature =
	/** Someone, or the app in their place, runs it on the board. */
	| 'storyteller'
	/** Characters with tokens, abilities and states such as poisoned. */
	| 'characters'
	| 'night'
	/** Players can be out of the game while it goes on, or by its end. */
	| 'death'
	/** Sides to be on, two or more, which the living are counted by. */
	| 'teams'
	| 'vote'
	| 'nominations'
	/** The dead keep a vote. */
	| 'ghostVote';

export type GameFeatures = ReadonlySet<GameFeature>;

/** A table of pieces, and a room before its game is chosen: none of them. */
export const NO_FEATURES: GameFeatures = new Set();

const having = (has: Record<GameFeature, boolean>): GameFeatures =>
	new Set((Object.keys(has) as GameFeature[]).filter((feature) => has[feature]));

/** What a game played on the board has. */
export function gameFeatures(ruleset: Ruleset): GameFeatures {
	const { alignments, day, death, nominations, rounds } = ruleset;
	const vote = day.kind !== 'none';
	const night = hasNights({ rounds });
	// A game whose votes the host counts by hand can still say who may be nominated, and when.
	const limits = [
		nominations.by,
		nominations.perDay,
		nominations.livingOnly,
		nominations.nominatedOnce
	];
	const ghostVote = death.vote === 'once';
	const teams = alignments.length > 1;
	return having({
		storyteller: true,
		characters: true,
		night,
		// The host can mark anyone dead by hand in a game with none of these.
		death: vote || night || ghostVote || teams,
		teams,
		vote,
		nominations: vote || limits.some((limit) => limit !== undefined),
		ghostVote
	});
}

/** What a game the app runs itself has. */
export function tableFeatures(rules: TableRules): GameFeatures {
	const election = 'election' in rules;
	const night = 'night' in rules;
	const word = 'clues' in rules;
	return having({
		storyteller: false,
		characters: false,
		night,
		// With cards anyone can be voted out; dice always leave a winner. A word game's players go
		// out only where its votes go on until a side has won.
		death: election || (night && !!rules.night.cards) || (word && rules.vote.until === 'won'),
		vote: election || night || word || 'ending' in rules || 'accusations' in rules,
		teams: false,
		nominations: false,
		ghostVote: false
	});
}
