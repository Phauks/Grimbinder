/**
 * Games of two rooms as data (Trevor, 2026-12-22, the plan for every game in one format): the
 * players are split between two rooms, the rooms' leaders trade players each round, and where two
 * of them end decides which side wins. Each is a game file like any other (`data/ruleset/`), read
 * by the same checks (`read-rooms.ts`); the code names no game, side or card, so another game of
 * this shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make fake
 * names").
 */
import {
	bundledRooms,
	type RoomsParts,
	type RoomsRules
} from '#lib/core/data/ruleset/read-rooms.ts';
import twoRooms from '#lib/core/data/ruleset/two-rooms.json' with { type: 'json' };

export type { RoomsParts, RoomsRules };

/** A card players are dealt. */
export type RoomsCard = RoomsParts['types'][number];
/** The rounds a game may have (`rooms.plans`). */
export type RoundPlan = RoomsParts['rooms']['plans'][number];

export const ROOMS_GAMES: readonly RoomsRules[] = [twoRooms].map(bundledRooms);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function roomsRules(id: string): RoomsRules {
	const rules = ROOMS_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown game of two rooms ${id}`);
	return rules;
}

export const isRoomsGame = (id: string): boolean => ROOMS_GAMES.some((game) => game.id === id);

export const cardOf = (rules: RoomsParts, id: string): RoomsCard | undefined =>
	rules.types.find((card) => card.id === id);

/** Whether it is one of the two cards that decide the game. */
export const isDecider = ({ rooms }: RoomsParts, id: string): boolean =>
	id === rooms.meet.seek || id === rooms.meet.hide;

/** The cards a host may add, beyond those the game always deals. */
export const extraCards = (rules: RoomsParts): readonly RoomsCard[] =>
	rules.types.filter((card) => !card.dealt && !isDecider(rules, card.id));

/** The two sides' ids: the one that wins when the two meet, then the one that wins apart. */
export function sidesOf(rules: RoomsParts): readonly [seek: string, hide: string] {
	const { seek, hide } = rules.rooms.meet;
	return [cardOf(rules, seek)!.alignment, cardOf(rules, hide)!.alignment];
}

/** The rounds of a game this many rounds long; none when it has no such plan. */
export const planOf = ({ rooms }: RoomsParts, rounds: number): RoundPlan | undefined =>
	rooms.plans.find((plan) => plan.seconds.length === rounds);

/** The fewest players a plan needs. */
export const planFrom = ({ setup }: RoomsParts, plan: RoundPlan): number =>
	Math.max(setup.min, plan.from ?? 0);
