/**
 * Secret word games of places as data (Trevor, 2026-12-22, the plan for every game in one
 * format): everyone but one player knows the place, and questions on a clock, accusations and a
 * guess at the place settle the round. Each is a game file like any other (`data/ruleset/`),
 * read by the same checks (`read-place.ts`); the code names no game or role, so another game of
 * this shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. The places and roles are the app's own. Names are the game's own (Trevor, 2026-12-17:
 * "there is no need to rename or make fake names").
 */
import {
	bundledPlace,
	type PlaceParts,
	type PlaceRules
} from '#lib/core/data/ruleset/read-place.ts';
import spyfall from '#lib/core/data/ruleset/spyfall.json' with { type: 'json' };

export type { PlaceRules };

export type PlaceRole = PlaceParts['types'][number];

export const PLACE_GAMES: readonly PlaceRules[] = [spyfall].map(bundledPlace);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function placeRules(id: string): PlaceRules {
	const rules = PLACE_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown game of places ${id}`);
	return rules;
}

export const isPlaceGame = (id: string): boolean => PLACE_GAMES.some((game) => game.id === id);

/** The role of everyone who knows the place. */
export const insideRole = (rules: PlaceParts): PlaceRole => rules.types.find((t) => t.rest)!;
/** The role of the one player who doesn't. */
export const outsideRole = (rules: PlaceParts): PlaceRole => rules.types.find((t) => !t.rest)!;
