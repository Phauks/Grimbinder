/**
 * How to write a whole secret word game (Trevor, 2026-12-22, the plan for every game in one
 * format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/word-parts.ts`).
 */
import undercover from '#lib/core/data/ruleset/undercover.json' with { type: 'json' };
import { WORD_PARTS } from '#lib/core/data/ruleset/word-parts.ts';
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const WORD_GUIDE_INTRO = [
	'Imposter, Undercover and A Fake Artist Goes to New York are secret word games: most players share a word, someone holds a near one or none, everyone gives a clue in turn, and the table votes. The app deals the words, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the six parts below: alignments, types, setup, word, clues and vote.',
	'One role is the rest, everyone not dealt another, and its players hold the word. Every other role holds a near word or none.',
	'Set vote.until to once for a game where one vote ends the round, as in Imposter, or to won for one where each vote puts a player out until a side has won, as in Undercover. Points and a player who writes the word go only with one vote.',
	'The words come from the app’s own lists, or the ones the host types at setup. The file only says which list setup starts with.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that someone is always without the word and that every side says what the table reads when it wins.'
];

/** Every object of a secret word game, outermost first, in the order a file is written. */
export const WORD_GUIDE: GuideObject[] = partObjects(WORD_PARTS);

const { alignments, types, setup, word, clues, vote, source } = undercover;

/** A whole file to start from: Undercover's own parts. */
export const WORD_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-undercover',
	name: 'My Undercover',
	version: 1,
	sources: [{ title: 'Undercover’s rules', url: source }],
	game: { alignments, types, setup, word, clues, vote }
};
