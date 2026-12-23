/**
 * How to write a whole secret word game of places (Trevor, 2026-12-22, the plan for every game
 * in one format), for the format guide: every object of the file's `game`, drawn from the specs
 * its reader checks (`data/ruleset/place-parts.ts`).
 */
import { PLACE_PARTS } from '#lib/core/data/ruleset/place-parts.ts';
import spyfall from '#lib/core/data/ruleset/spyfall.json' with { type: 'json' };
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const PLACE_GUIDE_INTRO = [
	'Spyfall is a secret word game of places: everyone but one player knows where they all are, and questions on a clock are to find that player out before they work out the place. The app deals the cards, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the seven parts below: alignments, types, setup, places, questions, accusations and points.',
	'There are two roles on two sides. One is the rest, everyone who knows the place, and one player has the other. setup is free and says how many can play.',
	'places lists every place a round may be at, each with the roles there, dealt one to each player who knows it. Leave a place’s roles out for a card that shows the place alone.',
	'Points add up from round to round, so the file says what each way a round ends is worth.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that no two places share a name.'
];

/** Every object of a game of places, outermost first, in the order a file is written. */
export const PLACE_GUIDE: GuideObject[] = partObjects(PLACE_PARTS);

const { alignments, types, setup, places, questions, accusations, points, source } = spyfall;

/** A whole file to start from: Spyfall's own parts, with two of its places. */
export const PLACE_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-spyfall',
	name: 'My Spyfall',
	version: 1,
	sources: [{ title: 'Spyfall’s rules', url: source }],
	game: {
		alignments,
		types,
		setup,
		places: places.slice(0, 2),
		questions,
		accusations,
		points
	}
};
