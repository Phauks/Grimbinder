/**
 * Games of two rooms as data (Trevor, 2026-12-22, the plan for every game in one format): the
 * players are split between two rooms, the rooms' leaders trade players each round, and where two
 * of them end decides which side wins. The app brings no game of this kind (Trevor, 2026-12-23:
 * "All games are workshop items"): each is a file from the Library, read by the same checks as
 * every game (`read-rooms.ts`), and the code names no game, side or card.
 */
import type { RoomsParts, RoomsRules } from '#lib/core/data/ruleset/read-rooms.ts';

export type { RoomsParts, RoomsRules };

/** A card players are dealt. */
export type RoomsCard = RoomsParts['types'][number];
/** The rounds a game may have (`rooms.plans`). */
export type RoundPlan = RoomsParts['rooms']['plans'][number];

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
