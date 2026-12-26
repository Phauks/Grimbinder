/**
 * How to write a whole secret word game (Trevor, 2026-12-22, the plan for every game in one
 * format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/word-parts.ts`).
 */
import starts from '#lib/core/data/ruleset/starts/word.json' with { type: 'json' };
import { WORD_PARTS } from '#lib/core/data/ruleset/word-parts.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { exampleFile } from './table-example.ts';

export const WORD_GUIDE_INTRO = [
	'Most players share a word, and someone holds a near one or none. Everyone gives a clue in turn, and the table votes. Nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the six parts below: alignments, types, setup, word, clues and vote.',
	'One role is the rest, everyone not dealt another, and its players hold the word. Every other role holds a near word or none.',
	'Set vote.until to once when one vote ends the round, or won when votes go on until a side has won. Points and a writer need once.',
	'The words come from the app’s own lists, or the ones the host types at setup. The file only says which list setup starts with.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens.',
	'Import checks that a table can always finish: for example, that someone is always without the word.'
];

/** Every object of a secret word game, outermost first, in the order a file is written. */
export const WORD_GUIDE: GuideObject[] = partObjects(WORD_PARTS);

/** A whole file to start from: what the Game designer starts one as. */
export const WORD_EXAMPLE = exampleFile(starts.won);
