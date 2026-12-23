/**
 * Changes to a game of two rooms being written (the Game designer), each taking the game's parts
 * and giving them back changed (`word-games/place-edit.ts` has a game of places'). A change that
 * would leave the game without what every table needs, such as a card for everyone else, isn't
 * made, or moves it to another card.
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { ROOMS_PARTS } from '#lib/core/data/ruleset/rooms-parts.ts';
import { MOST_ROUNDS, type RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { newId, withSetting } from '#lib/core/modes/table-edit.ts';
import {
	cardOf,
	isDecider,
	isRoomsGame,
	planFrom,
	ROOMS_GAMES,
	roomsRules,
	sidesOf,
	type RoomsCard,
	type RoundPlan
} from './rules.ts';

type Decider = keyof RoomsParts['rooms']['meet'];
type HostageRow = RoundPlan['hostages'][number];

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function roomsDraft(game: unknown): RoomsParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(ROOMS_PARTS.alignments.spec, own.alignments),
		types: filled(ROOMS_PARTS.types.spec, own.types),
		setup: filled(ROOMS_PARTS.setup.spec, own.setup),
		rooms: filled(ROOMS_PARTS.rooms.spec, own.rooms)
	};
}

/** One of the app's games of two rooms as a new game's parts, to change from there. */
export function roomsStart(id: string): RoomsParts {
	const { alignments, types, setup, rooms } = isRoomsGame(id) ? roomsRules(id) : ROOMS_GAMES[0]!;
	return structuredClone({ alignments, types, setup, rooms });
}

export const roomsTeamUsed = ({ types }: RoomsParts, id: string): boolean =>
	types.some((card) => card.alignment === id);

// The rounds.

const withPlans = (
	game: RoomsParts,
	change: (plans: readonly RoundPlan[]) => readonly RoundPlan[]
): RoomsParts => ({ ...game, rooms: { ...game.rooms, plans: change(game.rooms.plans) } });

const withPlan = (
	game: RoomsParts,
	at: number,
	change: (plan: RoundPlan) => RoundPlan
): RoomsParts =>
	withPlans(game, (plans) => plans.map((plan, i) => (i === at ? change(plan) : plan)));

/** Whether no other choice of rounds has this many: the host picks one by its number. */
const isFree = ({ rooms }: RoomsParts, rounds: number): boolean =>
	rounds >= 1 && rounds <= MOST_ROUNDS && rooms.plans.every((p) => p.seconds.length !== rounds);

export const canAddRound = (game: RoomsParts, at: number): boolean =>
	isFree(game, (game.rooms.plans[at]?.seconds.length ?? 0) + 1);
export const canRemoveRound = (game: RoomsParts, at: number): boolean =>
	isFree(game, (game.rooms.plans[at]?.seconds.length ?? 0) - 1);

/** The list with its last one again. */
const andAgain = (list: readonly number[]): number[] => [...list, list.at(-1) ?? 1];
const cut = (list: readonly number[], at: number): number[] => list.filter((_, i) => i !== at);
const put = (list: readonly number[], at: number, value: number): number[] =>
	list.map((old, i) => (i === at ? value : old));

/** The plan with every list that has a number for each round changed the same way. */
const eachRound = (plan: RoundPlan, change: (list: readonly number[]) => number[]): RoundPlan => ({
	...plan,
	seconds: change(plan.seconds),
	hostages: plan.hostages.map((row) => ({ ...row, each: change(row.each) }))
});

/** One round more, like the last. */
export const withNewRound = (game: RoomsParts, at: number): RoomsParts =>
	canAddRound(game, at) ? withPlan(game, at, (plan) => eachRound(plan, andAgain)) : game;

export const withoutRound = (game: RoomsParts, at: number, round: number): RoomsParts =>
	canRemoveRound(game, at)
		? withPlan(game, at, (plan) => eachRound(plan, (list) => cut(list, round)))
		: game;

export const withRoundSeconds = (
	game: RoomsParts,
	at: number,
	round: number,
	seconds: number
): RoomsParts =>
	withPlan(game, at, (plan) => ({ ...plan, seconds: put(plan.seconds, round, seconds) }));

/** The number of rounds the next choice would have: one more than the longest, or the most free. */
function nextRounds(game: RoomsParts): number | undefined {
	const longest = Math.max(0, ...game.rooms.plans.map((plan) => plan.seconds.length));
	if (isFree(game, longest + 1)) return longest + 1;
	for (let rounds = MOST_ROUNDS; rounds >= 1; rounds--) if (isFree(game, rounds)) return rounds;
	return undefined;
}

export const canAddPlan = (game: RoomsParts): boolean => nextRounds(game) !== undefined;

/** Another number of rounds for the host to choose, each like the last choice's. */
export function withNewPlan(game: RoomsParts): RoomsParts {
	const rounds = nextRounds(game);
	const like = game.rooms.plans.at(-1);
	if (rounds === undefined || !like) return game;
	const toLength = (list: readonly number[]) =>
		Array.from({ length: rounds }, (_, i) => list[i] ?? list.at(-1) ?? 1);
	return withPlans(game, (plans) => [...plans, eachRound(like, toLength)]);
}

/** The first is for any number of players, so it stays while the others may go. */
export const withoutPlan = (game: RoomsParts, at: number): RoomsParts =>
	at === 0 ? game : withPlans(game, (plans) => plans.filter((_, i) => i !== at));

/** The rows from the fewest players up, the first of them from the plan's own fewest. */
function rowsFrom(rows: readonly HostageRow[], fewest: number): HostageRow[] {
	const sorted = [...rows].sort((a, b) => a.from - b.from);
	const first = sorted.findLastIndex((row) => row.from <= fewest);
	return sorted
		.slice(Math.max(0, first))
		.map((row, i) => (i === 0 ? { ...row, from: fewest } : row));
}

/** The fewest players a choice of rounds needs; the game's own fewest leaves it out. */
export const withPlanFrom = (game: RoomsParts, at: number, from: number): RoomsParts =>
	at === 0
		? game
		: withPlan(game, at, (plan) => ({
				...withSetting(plan, 'from', from > game.setup.min ? from : undefined),
				hostages: rowsFrom(plan.hostages, Math.max(from, game.setup.min))
			}));

/** The players the game is for, every table still with a row that says how many go over. */
export function withRoomsPlayers(game: RoomsParts, min: number, max: number): RoomsParts {
	const setup = { ...game.setup, min, max };
	return withPlans({ ...game, setup }, (plans) =>
		plans.map((plan) => {
			const own = plan.from === undefined ? undefined : Math.min(plan.from, max);
			const fitted = withSetting(plan, 'from', own !== undefined && own > min ? own : undefined);
			const fewest = planFrom({ ...game, setup }, fitted);
			return {
				...fitted,
				hostages: rowsFrom(plan.hostages, fewest).filter((row, i) => i === 0 || row.from <= max)
			};
		})
	);
}

// How many go over.

const withRows = (
	game: RoomsParts,
	at: number,
	change: (rows: readonly HostageRow[]) => HostageRow[]
): RoomsParts => withPlan(game, at, (plan) => ({ ...plan, hostages: change(plan.hostages) }));

/** The table sizes a row may start from: after the row before it and before the next. */
export function rowRange(game: RoomsParts, at: number, row: number): { min: number; max: number } {
	const rows = game.rooms.plans[at]?.hostages ?? [];
	return {
		min: row === 0 ? (rows[0]?.from ?? game.setup.min) : rows[row - 1]!.from + 1,
		max:
			row === 0
				? (rows[0]?.from ?? game.setup.min)
				: (rows[row + 1]?.from ?? game.setup.max + 1) - 1
	};
}

export const canAddRow = (game: RoomsParts, at: number): boolean =>
	(game.rooms.plans[at]?.hostages.at(-1)?.from ?? game.setup.max) < game.setup.max;

/** A row for bigger tables, sending as many as the last. */
export const withNewRow = (game: RoomsParts, at: number): RoomsParts =>
	canAddRow(game, at)
		? withRows(game, at, (rows) => {
				const last = rows.at(-1)!;
				return [...rows, { from: Math.min(last.from + 5, game.setup.max), each: [...last.each] }];
			})
		: game;

export const withoutRow = (game: RoomsParts, at: number, row: number): RoomsParts =>
	row === 0 ? game : withRows(game, at, (rows) => rows.filter((_, i) => i !== row));

export const withRowFrom = (game: RoomsParts, at: number, row: number, from: number): RoomsParts =>
	withRows(game, at, (rows) => rows.map((r, i) => (i === row ? { ...r, from } : r)));

export const withHostages = (
	game: RoomsParts,
	at: number,
	row: number,
	round: number,
	count: number
): RoomsParts =>
	withRows(game, at, (rows) =>
		rows.map((r, i) => (i === row ? { ...r, each: put(r.each, round, count) } : r))
	);

/** The row a table of this size plays by. */
export const rowFor = (plan: RoundPlan, players: number): number =>
	Math.max(
		0,
		plan.hostages.findLastIndex((row) => row.from <= players)
	);

// The cards.

const withCard = (
	game: RoomsParts,
	id: string,
	change: (card: RoomsCard) => RoomsCard
): RoomsParts => ({
	...game,
	types: game.types.map((card) => (card.id === id ? change(card) : card))
});

/** A card in words of its own: its name, the name for several, and what it needs to win. */
export const withCardText = (
	game: RoomsParts,
	id: string,
	key: 'one' | 'many' | 'ability',
	text: string
): RoomsParts => withCard(game, id, (card) => ({ ...card, [key]: text }));

/** A card more, on neither side when the game has such a team, for the host to add. */
export function withNewRoomsCard(game: RoomsParts, name: string): RoomsParts {
	const sides = sidesOf(game);
	const team = game.alignments.find((side) => !sides.includes(side.id)) ?? game.alignments[0];
	if (!team) return game;
	const card: RoomsCard = {
		id: newId(name, game.types),
		one: name,
		many: name,
		alignment: team.id,
		ability: ''
	};
	const added = sides.includes(team.id) ? card : { ...card, wins: { predicts: true as const } };
	return { ...game, types: [...game.types, added] };
}

/** Whether the game can do without this card: every table needs the others. */
export const canRemoveCard = (game: RoomsParts, id: string): boolean =>
	!isDecider(game, id) && !cardOf(game, id)?.dealt;

export const withoutCard = (game: RoomsParts, id: string): RoomsParts =>
	canRemoveCard(game, id) ? { ...game, types: game.types.filter((card) => card.id !== id) } : game;

/** Whether a card may change teams: the two who decide the game and the rest hold theirs. */
export const canChangeTeam = (game: RoomsParts, id: string): boolean =>
	!isDecider(game, id) && cardOf(game, id)?.dealt !== 'rest';

/** The card on another team; off the two sides it needs a way to win of its own. */
export function withCardTeam(game: RoomsParts, id: string, team: string): RoomsParts {
	if (!canChangeTeam(game, id)) return game;
	const onSide = sidesOf(game).includes(team);
	return withCard(game, id, (card) => ({
		...withSetting(card, 'wins', onSide ? undefined : (card.wins ?? { predicts: true })),
		alignment: team
	}));
}

/** Whether a card may be the one dealt this way, when it isn't. */
export const canDeal = (game: RoomsParts, id: string, dealt: RoomsCard['dealt']): boolean => {
	const card = cardOf(game, id);
	if (!card || isDecider(game, id)) return false;
	// One card of each side is the rest, and one evens them out, so neither can just stop.
	if (dealt === undefined) return !card.dealt;
	if (dealt === 'odd') return card.dealt !== 'rest';
	return sidesOf(game).includes(card.alignment);
};

/** Deals a card this way, and the one that was in its place as this one was. */
export function withDealt(game: RoomsParts, id: string, dealt: RoomsCard['dealt']): RoomsParts {
	const card = cardOf(game, id);
	if (!card || card.dealt === dealt || !canDeal(game, id, dealt)) return game;
	const before = game.types.find(
		(other) => other.dealt === dealt && (dealt === 'odd' || other.alignment === card.alignment)
	);
	const placed = before
		? withCard(game, before.id, (other) => withSetting(other, 'dealt', card.dealt))
		: game;
	return withCard(placed, id, (own) => withSetting(own, 'dealt', dealt));
}

/** How a card on neither side wins. */
export const withWins = (
	game: RoomsParts,
	id: string,
	wins: NonNullable<RoomsCard['wins']>
): RoomsParts => withCard(game, id, (card) => ({ ...card, wins }));

/** The cards that may decide the game in this place: its own side's, or the other one, to swap. */
export function deciderChoices(game: RoomsParts, which: Decider): readonly RoomsCard[] {
	const { meet } = game.rooms;
	const side = cardOf(game, meet[which])?.alignment;
	return game.types.filter(
		(card) => isDecider(game, card.id) || (card.alignment === side && !card.dealt)
	);
}

/**
 * Another card in one of the two deciding places. The cards that won by the one it takes over
 * from win by it instead; picking the other decider swaps the two, and moves no one's goal.
 */
export function withDecider(game: RoomsParts, which: Decider, id: string): RoomsParts {
	const { meet } = game.rooms;
	const was = meet[which];
	if (was === id) return game;
	const other: Decider = which === 'seek' ? 'hide' : 'seek';
	const swap = meet[other] === id;
	const next = {
		...game,
		rooms: { ...game.rooms, meet: { ...meet, [which]: id, ...(swap ? { [other]: was } : {}) } }
	};
	if (swap) return next;
	const moved = ({ wins }: RoomsCard): RoomsCard['wins'] => {
		if (wins && 'with' in wins && wins.with === was) return { with: id };
		if (wins && 'away' in wins && wins.away === was) return { away: id };
		return wins;
	};
	return {
		...next,
		types: next.types.map((card) => (card.wins ? { ...card, wins: moved(card) } : card))
	};
}

/** The fewest players at which one may show only a colour; never when undefined. */
export const withColourFrom = (game: RoomsParts, from: number | undefined): RoomsParts => ({
	...game,
	rooms: withSetting(game.rooms, 'colourFrom', from)
});
