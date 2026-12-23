/**
 * How to write a whole quick guessing game (Trevor, 2026-12-22, the plan for every game in one
 * format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/quick-parts.ts`).
 */
import headsUp from '#lib/core/data/ruleset/heads-up.json' with { type: 'json' };
import { QUICK_PARTS } from '#lib/core/data/ruleset/quick-parts.ts';
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const QUICK_GUIDE_INTRO = [
	'Heads Up! is a quick guessing game: each player in turn guesses as many words as they can from the clues the others shout, before the clock runs out. The app picks the words, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the three parts below: setup, words and turns.',
	'Everyone plays for themselves, so there are no alignments or types. setup is free and says how many can play.',
	'The words come from the app’s own lists, or the ones the host types at setup. The file only says which list setup starts with.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.'
];

/** Every object of a quick guessing game, outermost first, in the order a file is written. */
export const QUICK_GUIDE: GuideObject[] = partObjects(QUICK_PARTS);

const { setup, words, turns, source } = headsUp;

/** A whole file to start from: Heads Up!'s own parts. */
export const QUICK_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-heads-up',
	name: 'My Heads Up!',
	version: 1,
	sources: [{ title: 'Heads Up!’s app page', url: source }],
	game: { setup, words, turns }
};
