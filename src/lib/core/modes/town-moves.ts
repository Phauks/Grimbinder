/**
 * Moving players between the towns of a game (plan M246; Trevor, 2027-01-01: "more precise about
 * where they arrive to as well"): who goes where, planned before any of it happens. A player keeps
 * their seat's id, so what others wrote about them comes along.
 */
import type { CommandOf } from '#lib/core/engine/commands.ts';
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';
import { replay, type GameSession } from '#lib/core/engine/log.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import type { TownMove } from '#lib/core/sync/room-game-towns.ts';

/** The player at `seatId` of town `from` goes to town `to`, to sit straight after seat `after`. */
export interface PlannedMove {
	from: number;
	seatId: SeatId;
	to: number;
	/** Of that town, or someone moving there too. */
	after: SeatId;
}

/** A place at a town's table while moves are planned. */
export interface PlannedPlace {
	seatId: SeatId;
	/** The town whose game has the seat now. */
	town: number;
	/** `leaving` is still shown, as its player goes only once the moves are made. */
	moving?: 'leaving' | 'arriving';
}

type Towns = readonly Pick<Game, 'seating' | 'seats'>[];

/** A town's table with everyone who is to leave it and arrive there, in seating order. */
export function plannedPlaces(
	towns: Towns,
	moves: readonly PlannedMove[],
	town: number
): PlannedPlace[] {
	const places = towns[town].seating.map((seatId): PlannedPlace => {
		const leaving = moves.some((m) => m.seatId === seatId);
		return { seatId, town, ...(leaving && { moving: 'leaving' }) };
	});
	for (const { from, seatId, to, after } of moves) {
		if (to !== town) continue;
		const at = places.findIndex((p) => p.seatId === after) + 1;
		places.splice(at || places.length, 0, { seatId, town: from, moving: 'arriving' });
	}
	return places;
}

/** The two who sit beside that seat once everyone has moved; none at a table without others. */
export function besideAfter(
	places: readonly PlannedPlace[],
	seatId: SeatId
): [PlannedPlace, PlannedPlace] | undefined {
	const stay = places.filter((p) => p.moving !== 'leaving');
	const at = stay.findIndex((p) => p.seatId === seatId);
	if (at < 0 || stay.length < 2) return undefined;
	return [stay.at(at - 1)!, stay[(at + 1) % stay.length]];
}

/** The plan without that player's move; who was to sit after them sits where they would have. */
export function withoutMove(moves: readonly PlannedMove[], seatId: SeatId): PlannedMove[] {
	const gone = moves.find((m) => m.seatId === seatId);
	if (!gone) return [...moves];
	return moves
		.filter((m) => m !== gone)
		.map((m) => (m.to === gone.to && m.after === seatId ? { ...m, after: gone.after } : m));
}

/** How many leave that town. */
export const leavingTown = (moves: readonly PlannedMove[], town: number): number =>
	moves.filter((m) => m.from === town).length;

/** The change in each town's game, and where the room puts each seat. */
export interface MadeMoves {
	games: { town: number; command: CommandOf<'MoveBetweenTowns'> }[];
	room: TownMove[];
}

/** What makes the moves that were planned. */
export function makeMoves(towns: Towns, moves: readonly PlannedMove[]): MadeMoves {
	const room: TownMove[] = [];
	const games = towns.flatMap((_, town) => {
		const stay = plannedPlaces(towns, moves, town).filter((p) => p.moving !== 'leaving');
		const left = moves.filter((m) => m.from === town).map((m) => m.seatId);
		const came = stay.flatMap(({ seatId, town: from, moving }, position) => {
			if (!moving) return [];
			room.push({ from, seatId, to: town, at: position });
			return [{ seat: towns[from].seats[seatId], position }];
		});
		if (!left.length && !came.length) return [];
		return [{ town, command: { type: 'MoveBetweenTowns' as const, left, came } }];
	});
	return { games, room };
}

/**
 * The game of `town` goes back or on in its history, to `after`. What the other towns change with
 * it, so that a player who went between them is still in one town: who is back here leaves the
 * other, and who is gone from here sits there again, where they sat.
 */
export function followStep(
	towns: readonly GameSession[],
	town: number,
	after: Pick<Game, 'seating'>
): MadeMoves {
	const before = towns[town].game;
	const back = after.seating.filter((id) => !before.seats[id]);
	const gone = before.seating.filter((id) => !after.seating.includes(id));
	const room: TownMove[] = [];
	const games = towns.flatMap((session, other) => {
		const { seating, seats } = session.game;
		if (other === town) return [];
		const left = back.filter((id) => seats[id]);
		for (const seatId of left)
			room.push({ from: other, seatId, to: town, at: after.seating.indexOf(seatId) });
		const came = gone
			.flatMap((seatId) => {
				const at = seats[seatId] ? undefined : placeLeft(session, seatId);
				return at === undefined ? [] : [{ seat: before.seats[seatId], at }];
			})
			.sort((a, b) => a.at - b.at)
			.map(({ seat, at }, i) => ({
				seat,
				position: Math.min(at, seating.length - left.length + i)
			}));
		for (const { seat, position } of came)
			room.push({ from: town, seatId: seat.seatId, to: other, at: position });
		if (!left.length && !came.length) return [];
		return [{ town: other, command: { type: 'MoveBetweenTowns' as const, left, came } }];
	});
	return { games, room };
}

/** Where that seat was when its player last went from this game to another town. */
function placeLeft({ log }: GameSession, seatId: SeatId): number | undefined {
	const at = appliedEntries(log).findLastIndex(
		({ command, events }) =>
			command === 'MoveBetweenTowns' &&
			events.some((e) => e.type === 'SeatRemoved' && e.seatId === seatId)
	);
	return at < 1 ? undefined : replay({ ...log, cursor: at }).seating.indexOf(seatId);
}
