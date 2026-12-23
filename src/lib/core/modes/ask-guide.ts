/**
 * How to write a whole secret word game of questions (Trevor, 2026-12-22, the plan for every
 * game in one format), for the format guide: every object of the file's `game`, drawn from the
 * specs its reader checks (`data/ruleset/ask-parts.ts`).
 */
import { ASK_PARTS } from '#lib/core/data/ruleset/ask-parts.ts';
import werewords from '#lib/core/data/ruleset/werewords.json' with { type: 'json' };
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const ASK_GUIDE_INTRO = [
	'Insider and Werewords are secret word games of questions: one player, known to all, knows the word and answers the table’s questions on a clock, others know it in secret, and then one of those is looked for. The app deals the word, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the six parts below: alignments, types, setup, word, questions and ending.',
	'One role is the rest, everyone not dealt another, and its players don’t know the word. The others’ cards may show it.',
	'A free setup deals one of every other role. For more of one, or other counts at other table sizes, write a table.',
	'ending.found says who is looked for once the word is found, and ending.missed who is when it isn’t. Name a role in by for its players to show themselves and choose, or leave it out for everyone to point.',
	'The words come from the app’s own lists, or the ones the host types at setup. The file only says which list setup starts with.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that whoever is looked for is dealt at every table size.'
];

/** Every object of a game of questions, outermost first, in the order a file is written. */
export const ASK_GUIDE: GuideObject[] = partObjects(ASK_PARTS);

const { alignments, types, setup, word, questions, ending, source } = werewords;

/** A whole file to start from: Werewords' own parts. */
export const ASK_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-werewords',
	name: 'My Werewords',
	version: 1,
	sources: [{ title: 'Werewords’ rules', url: source }],
	game: { alignments, types, setup, word, questions, ending }
};
