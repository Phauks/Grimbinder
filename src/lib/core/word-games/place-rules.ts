/**
 * Secret word games of places as data (Trevor, 2026-12-22, the plan for every game in one
 * format): everyone but one player knows the place, and questions on a clock, accusations and a
 * guess at the place settle the round. The app brings no game of this kind (Trevor, 2026-12-23:
 * "All games are workshop items"): each is a file from the Library, read by the same checks as
 * every game (`read-place.ts`), and the code names no game or role.
 */
import type { PlaceParts, PlaceRules } from '#lib/core/data/ruleset/read-place.ts';

export type { PlaceRules };

export type PlaceRole = PlaceParts['types'][number];

/** The role of everyone who knows the place. */
export const insideRole = (rules: PlaceParts): PlaceRole => rules.types.find((t) => t.rest)!;
/** The role of the one player who doesn't. */
export const outsideRole = (rules: PlaceParts): PlaceRole => rules.types.find((t) => !t.rest)!;
