/**
 * How to write a whole one night game (Trevor, 2026-12-22, the plan for every game in one
 * format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/night-parts.ts`).
 */
import starts from '#lib/core/data/ruleset/starts/one-night.json' with { type: 'json' };
import { NIGHT_PARTS } from '#lib/core/data/ruleset/night-parts.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { exampleFile } from './table-example.ts';

export const NIGHT_GUIDE_INTRO = [
	'In a one night game, everyone gets a role, one night passes, the table talks, and one vote ends it. The app deals the roles and runs the night, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the five parts below: alignments, types, setup, night and vote.',
	'Set night.cards for roles that look at and swap cards in a fixed order, or night.dice for players who wake at the hour their die shows, and never both.',
	'With cards, the host picks the cards, so setup is free. With dice, setup is a sheet of the roles dealt at each player count.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that there are enough cards for the largest table and that every side has a way to win.'
];

/** Every object of a one night game, outermost first, in the order a file is written. */
export const NIGHT_GUIDE: GuideObject[] = partObjects(NIGHT_PARTS);

/** A whole file to start from: what the Game designer starts one as. */
export const NIGHT_EXAMPLE = exampleFile(starts.cards);
