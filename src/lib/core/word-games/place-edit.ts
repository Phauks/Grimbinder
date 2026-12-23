/**
 * Changes to a game of places being written (the Game designer), each taking the game's parts
 * and giving them back changed (`ask-edit.ts` has a game of questions').
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { PLACE_PARTS } from '#lib/core/data/ruleset/place-parts.ts';
import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { withSetting } from '#lib/core/modes/table-edit.ts';
import { isPlaceGame, PLACE_GAMES, placeRules } from './place-rules.ts';

type Place = PlaceParts['places'][number];

/** The fewest places a game has, so there is something to work out (`read-place.ts`). */
const LEAST_PLACES = 2;

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function placeDraft(game: unknown): PlaceParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(PLACE_PARTS.alignments.spec, own.alignments),
		types: filled(PLACE_PARTS.types.spec, own.types),
		setup: filled(PLACE_PARTS.setup.spec, own.setup),
		places: filled(PLACE_PARTS.places.spec, own.places),
		questions: filled(PLACE_PARTS.questions.spec, own.questions),
		accusations: filled(PLACE_PARTS.accusations.spec, own.accusations),
		points: filled(PLACE_PARTS.points.spec, own.points)
	};
}

/** One of the app's games of places as a new game's parts, to change from there. */
export function placeStart(id: string): PlaceParts {
	const { alignments, types, setup, places, questions, accusations, points } = isPlaceGame(id)
		? placeRules(id)
		: PLACE_GAMES[0]!;
	return structuredClone({ alignments, types, setup, places, questions, accusations, points });
}

export const placeTeamUsed = ({ types }: PlaceParts, id: string): boolean =>
	types.some((role) => role.alignment === id);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A place more, unless the game has it: players pick one by its name. */
export const withNewPlace = (game: PlaceParts, name: string): PlaceParts =>
	game.places.some((place) => sameName(place.name, name))
		? game
		: { ...game, places: [...game.places, { name }] };

export const canRemovePlace = ({ places }: PlaceParts): boolean => places.length > LEAST_PLACES;

export const withoutPlace = (game: PlaceParts, at: number): PlaceParts => ({
	...game,
	places: game.places.filter((_, i) => i !== at)
});

const withPlace = (game: PlaceParts, at: number, change: (place: Place) => Place): PlaceParts => ({
	...game,
	places: game.places.map((place, i) => (i === at ? change(place) : place))
});

export const withPlaceName = (game: PlaceParts, at: number, name: string): PlaceParts =>
	withPlace(game, at, (place) => ({ ...place, name }));

/** Who may be at a place; none leaves its cards showing the place alone. */
export const withPlaceRoles = (
	game: PlaceParts,
	at: number,
	roles: readonly string[]
): PlaceParts =>
	withPlace(game, at, (place) => withSetting(place, 'roles', roles.length ? roles : undefined));

/** The questions or accusations with one of their switches on, or left out. */
export const withStraightBack = (game: PlaceParts, on: boolean): PlaceParts => ({
	...game,
	questions: withSetting(game.questions, 'straightBack', on || undefined)
});
export const withLastAccusations = (game: PlaceParts, on: boolean): PlaceParts => ({
	...game,
	accusations: withSetting(game.accusations, 'last', on || undefined)
});
