/**
 * How to write a whole game of made-up answers (Trevor, 2026-12-22, the plan for every game in
 * one format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/bluff-parts.ts`).
 */
import { BLUFF_PARTS } from '#lib/core/data/ruleset/bluff-parts.ts';
import starts from '#lib/core/data/ruleset/starts/bluff.json' with { type: 'json' };
import { partObjects, type GuideObject } from './guide-objects.ts';
import { exampleFile } from './table-example.ts';

export const BLUFF_GUIDE_INTRO = [
	'Each turn asks a strange question. One player answers truly, the others make answers up, and the player guessing picks out the fakes. Nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the five parts below: types, setup, answers, turns and points.',
	'There are no alignments, and two roles: one player has the real answer, and the rest make one up. setup is free and says how many can play.',
	'The questions come from the app’s own lists. The file only says which kind setup starts with, and every kind when it names none.',
	'Points add up from turn to turn, so the file says what each answer picked out or missed is worth.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens.',
	'Import checks that a table can always finish: for example, that there is a made-up answer to find at the smallest table.'
];

/** Every object of a game of made-up answers, outermost first, in the order a file is written. */
export const BLUFF_GUIDE: GuideObject[] = partObjects(BLUFF_PARTS);

/** A whole file to start from: what the Game designer starts one as. */
export const BLUFF_EXAMPLE = exampleFile(starts.bluff);
