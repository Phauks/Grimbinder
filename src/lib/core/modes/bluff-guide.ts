/**
 * How to write a whole game of made-up answers (Trevor, 2026-12-22, the plan for every game in
 * one format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/bluff-parts.ts`).
 */
import { BLUFF_PARTS } from '#lib/core/data/ruleset/bluff-parts.ts';
import soundsFishy from '#lib/core/data/ruleset/sounds-fishy.json' with { type: 'json' };
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const BLUFF_GUIDE_INTRO = [
	'Sounds Fishy is a game of made-up answers: each turn asks a strange question, everyone but one player answers it, one of them truly, and the player guessing picks out the made-up answers. The app asks the questions, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the five parts below: types, setup, answers, turns and points.',
	'Everyone plays for themselves, so there are no alignments. There are two roles: one is the rest, everyone who makes an answer up, and one player has the other. setup is free and says how many can play.',
	'The questions come from the app’s own lists. The file only says which kind setup starts with, and every kind when it names none.',
	'Points add up from turn to turn, so the file says what each answer picked out or missed is worth.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that there is a made-up answer to find at the smallest table.'
];

/** Every object of a game of made-up answers, outermost first, in the order a file is written. */
export const BLUFF_GUIDE: GuideObject[] = partObjects(BLUFF_PARTS);

const { types, setup, answers, turns, points, source } = soundsFishy;

/** A whole file to start from: Sounds Fishy's own parts. */
export const BLUFF_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-sounds-fishy',
	name: 'My Sounds Fishy',
	version: 1,
	sources: [{ title: 'Sounds Fishy’s rules', url: source }],
	game: { types, setup, answers, turns, points }
};
