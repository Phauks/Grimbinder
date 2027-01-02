/**
 * Several towns in one room (plan M246; Trevor, 2027-01-01: "One room with both towns"): one code,
 * one call and one list of people, with a game for each town. Moving to another town changes only
 * which game someone is in and their seat there.
 *
 * The first town's game is where every room keeps its game, in `RoomState` itself, and the others'
 * are beside it. `inTown` is the room as one town sees it, an ordinary `RoomState`, so the rules of
 * a room don't know of towns; `withTown` puts what they made of it back. A room with one game has
 * none of this, and both hand it back as it is.
 *
 * Not to be confused with room-towns.ts, the Public Town displays of a room.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import { nameKey } from './room-names.ts';
import type { RoomMember, RoomState } from './room.ts';

/** More than any mode has, and few enough for one room to keep. */
export const MAX_GAME_TOWNS = 6;
const GAME_ID = /^[\w-]{1,64}$/;

/** Which parts of the room are a town's own. A new part of `RoomState` has to say which it is. */
const PARTS: Record<Exclude<keyof Required<RoomState>, 'members'>, 'town' | 'room' | 'lens'> = {
	schemaVersion: 'room',
	hostKeyHash: 'room',
	formerHost: 'room',
	gameId: 'town',
	public: 'town',
	storytellerFlags: 'room',
	storytellerShowMark: 'room',
	storytellerMark: 'room',
	storytellerNameColour: 'room',
	seatStats: 'town',
	vote: 'town',
	grimViewers: 'town',
	ended: 'town',
	choosing: 'room',
	scriptVote: 'room',
	feedback: 'town',
	guesses: 'town',
	following: 'town',
	roles: 'town',
	storytellerBuiltAt: 'room',
	newestBuiltAt: 'room',
	pictures: 'room',
	messages: 'town',
	inbox: 'room',
	storytellerTwoWay: 'room',
	spectatorsMuted: 'room',
	noSpectators: 'room',
	transfer: 'room',
	removed: 'room',
	secretChoice: 'town',
	seatingOpen: 'town',
	countOff: 'town',
	nominating: 'town',
	nominationVote: 'town',
	nightInfo: 'town',
	travellerPick: 'town',
	art: 'room',
	soundPacks: 'room',
	needs: 'room',
	party: 'room',
	lobby: 'room',
	waiting: 'room',
	stage: 'town',
	slowVotes: 'town',
	slowPlans: 'town',
	over: 'town',
	storytellerLeftAt: 'room',
	standIn: 'room',
	standInCopy: 'room',
	storytellerName: 'room',
	storytellerAvatar: 'room',
	coStorytellers: 'room',
	severalRan: 'room',
	townGames: 'room',
	otherTowns: 'room',
	seenFrom: 'lens'
};

/** What a town has of its own. */
export type TownGame = Partial<Omit<RoomState, 'members' | 'hostKeyHash'>>;

export interface GameTownsRoom {
	/** The towns' games, in the towns' order; only with several. */
	townGames?: string[];
	/** The second town's game and on, as the first one's is the room's. */
	otherTowns?: TownGame[];
	/** The town this is the room as seen from (`inTown`); never stored. */
	seenFrom?: number;
}

/** What a Storyteller's device says of the towns. */
export type GameTownsMessage =
	/** The games it runs, one for each town in order; one game or none when it has a single town. */
	| { type: 'game-towns'; games: string[] }
	/** This device looks at that town now, and what it says is about that one. */
	| { type: 'open-game-town'; town: number }
	/** What it says to another town than the one it has open. */
	| { type: 'in-game-town'; town: number; message: { type: string } }
	/** Players go on in another town, each with the seat they have. */
	| { type: 'move-between-towns'; moves: TownMove[] };

/**
 * The seat `seatId` of town `from` goes to town `to`, where it is at place `at` (from 0) once
 * everyone has moved.
 */
export interface TownMove {
	from: number;
	seatId: SeatId;
	to: number;
	at: number;
}

/** What the Storytellers' devices hear of them. */
export type GameTownsNews =
	/** The towns' games, and which one this device has open. */
	| { type: 'game-towns'; games: string[]; open: number }
	/** What the devices that have that town open are told, for this one's Towns tab. */
	| { type: 'from-game-town'; town: number; message: { type: string } };

/** Which town a player is in, of how many; absent in a room with one. */
export interface TownPlace {
	/** From 0. */
	town: number;
	of: number;
	/** The first town's game: their notes and guesses are kept by it, so they come along on a move. */
	notes: string;
}

const MESSAGES: readonly string[] = [
	'game-towns',
	'open-game-town',
	'move-between-towns'
] satisfies GameTownsMessage['type'][];

/** Those about the towns themselves; `in-game-town` is a message to one of them. */
export const isGameTownsMessage = (message: {
	type: string;
}): message is Exclude<GameTownsMessage, { type: 'in-game-town' }> =>
	MESSAGES.includes(message.type);

export const severalTowns = (room: GameTownsRoom): boolean => (room.townGames?.length ?? 0) > 1;

/** How many towns the room's game has. */
export const townCount = (room: GameTownsRoom): number =>
	severalTowns(room) ? room.townGames!.length : 1;

export const isTown = (room: GameTownsRoom, town: unknown): town is number =>
	Number.isInteger(town) && (town as number) >= 0 && (town as number) < townCount(room);

/** The town a member is in, or was last: someone with no seat watches that one. */
export const townOf = (room: RoomState, memberId: string): number => {
	const town = room.members.find((m) => m.memberId === memberId)?.inTown;
	return isTown(room, town) ? town : 0;
};

/** Where that is, for their own device to say. */
export const townPlace = (room: RoomState): { place?: TownPlace } =>
	severalTowns(room)
		? { place: { town: room.seenFrom ?? 0, of: townCount(room), notes: room.townGames![0] } }
		: {};

/** The parts of `room` that are `which`. */
function parts(room: RoomState, which: 'town' | 'room'): TownGame {
	const mine = Object.entries(room).filter(([key]) => PARTS[key as keyof typeof PARTS] === which);
	return Object.fromEntries(mine) as TownGame;
}

/** Someone seated in another town is none of this one's. Who has no seat may take one in any. */
const isElsewhere = (member: RoomMember, town: number): boolean =>
	member.seatId !== undefined && (member.inTown ?? 0) !== town;

/** The room as town `town` sees it: its game, and everyone but the other towns' players. */
export function inTown(room: RoomState, town: number): RoomState {
	if (!severalTowns(room)) return room;
	return {
		hostKeyHash: room.hostKeyHash,
		...parts(room, 'room'),
		...(town ? room.otherTowns?.[town - 1] : parts(room, 'town')),
		members: room.members.filter((m) => !isElsewhere(m, town)),
		seenFrom: town
	};
}

/** `room` with what was made of it as seen from `town` (`inTown`). */
export function withTown(room: RoomState, town: number, seen: RoomState): RoomState {
	if (!severalTowns(room)) return town ? room : withoutLens(seen);
	const { townGames, otherTowns = [] } = room;
	const theirs = new Map(seen.members.map((m) => [m.memberId, m]));
	/** Someone who sat down here is part of this town's game now. */
	const seated = (now: RoomMember, was?: RoomMember): RoomMember => {
		if (now.seatId === undefined) return now;
		const came = (was?.inTown ?? 0) !== town;
		return placed(came ? { ...now, game: townGames![town] } : now, town);
	};
	const members = room.members.flatMap((was) => {
		if (isElsewhere(was, town)) return [was];
		const now = theirs.get(was.memberId);
		theirs.delete(was.memberId);
		return now ? [now.seatId ? seated(now, was) : placed(now, was.inTown)] : [];
	});
	for (const came of theirs.values()) members.push(seated(came));
	return {
		hostKeyHash: seen.hostKeyHash,
		...parts(seen, 'room'),
		...(town ? parts(room, 'town') : parts(seen, 'town')),
		members,
		townGames,
		otherTowns: otherTowns.map((game, i) => (i === town - 1 ? parts(seen, 'town') : game))
	};
}

function withoutLens(room: RoomState): RoomState {
	if (room.seenFrom === undefined) return room;
	const { seenFrom: _town, ...rest } = room;
	void _town;
	return rest;
}

function placed(member: RoomMember, town: number | undefined): RoomMember {
	if ((member.inTown ?? 0) === (town ?? 0)) return member;
	const { inTown: _was, ...rest } = member;
	void _was;
	return town ? { ...rest, inTown: town } : rest;
}

/** `change` made in every town; the same room when it changed none. */
export function inEachTown(
	room: RoomState,
	change: (seen: RoomState, town: number) => RoomState
): RoomState {
	if (!severalTowns(room)) return change(room, 0);
	let now = room;
	for (let town = 0; town < townCount(room); town++) {
		const seen = inTown(now, town);
		const next = change(seen, town);
		if (next !== seen) now = withTown(now, town, next);
	}
	return now;
}

/** Each town's own view of the room, in order. */
export const everyTown = (room: RoomState): RoomState[] =>
	Array.from({ length: townCount(room) }, (_, town) => inTown(room, town));

/**
 * The games the Storyteller runs here. A town whose game is still the same one goes on as it was,
 * with its players in their seats. `started` are the towns with another game, or that are gone:
 * what the room keeps of their old games goes. The same room when nothing is new.
 */
export function setTownGames(
	room: RoomState,
	sent: unknown
): { room: RoomState; started: number[] } {
	const same = { room, started: [] };
	const games = Array.isArray(sent) ? sent : [];
	if (games.length > MAX_GAME_TOWNS || new Set(games).size !== games.length) return same;
	if (!games.every((id): id is string => typeof id === 'string' && GAME_ID.test(id))) return same;
	const several = games.length > 1;
	if (!several && !severalTowns(room)) return same;
	const before = severalTowns(room) ? room.townGames! : [room.gameId];
	if (several && games.length === before.length && games.every((id, i) => id === before[i]))
		return same;
	// Going on with one town, the first one's game stays on the table until the next one is there.
	const goesOn = (town: number) =>
		several ? games[town] === before[town] : town === 0 && severalTowns(room);
	const length = Math.max(games.length, before.length, 1);
	const started = Array.from({ length }, (_, town) => town).filter((town) => !goesOn(town));
	const { townGames: _games, otherTowns = [], ...rest } = room;
	void _games;
	const members = room.members.map((m): RoomMember => {
		if (goesOn(m.inTown ?? 0)) return m;
		const { seatId: _seat, inTown: _town, ...person } = m;
		void _seat;
		void _town;
		return person;
	});
	// The first town's old game gives way as its next one is published, as in any room.
	if (!several) return { room: { ...rest, members }, started };
	const others = games.slice(1).map((_, i) => (goesOn(i + 1) ? (otherTowns[i] ?? {}) : {}));
	return { room: { ...rest, members, townGames: games, otherTowns: others }, started };
}

/** Whether `gameId` may be on that town's table: with several, each town has its own. */
export const isTownsGame = (room: RoomState, gameId: unknown): boolean =>
	!severalTowns(room) || room.townGames![room.seenFrom ?? 0] === gameId;

const isMove = (room: RoomState, move: Partial<TownMove> | null): move is TownMove =>
	!!move &&
	isTown(room, move.from) &&
	isTown(room, move.to) &&
	move.from !== move.to &&
	Number.isInteger(move.at) &&
	!!inTown(room, move.from).public?.seats.some((s) => s.seatId === move.seatId);

/**
 * These seats go on in another town, with their players and what they wrote with the Storyteller.
 * The room puts them at the tables itself, as nobody may have the other town open to publish it.
 */
export function moveBetweenTowns(room: RoomState, moves: unknown): RoomState {
	if (!severalTowns(room) || !Array.isArray(moves)) return room;
	const going = (moves as (Partial<TownMove> | null)[])
		.filter((move) => isMove(room, move))
		// Each place is right once those before it are taken.
		.sort((a, b) => a.at - b.at);
	if (!going.length) return room;
	const seatOf = ({ from, seatId }: TownMove) =>
		inTown(room, from).public!.seats.find((s) => s.seatId === seatId)!;
	let next = room;
	for (const town of room.townGames!.keys()) {
		const seen = inTown(next, town);
		if (!seen.public) continue;
		const moved = new Set(going.filter((m) => [m.from, m.to].includes(town)).map((m) => m.seatId));
		if (!moved.size) continue;
		const seats = seen.public.seats.filter((s) => !moved.has(s.seatId));
		for (const move of going) if (move.to === town) seats.splice(move.at, 0, seatOf(move));
		const numbered = seats.map((seat, i) => ({ ...seat, seatNumber: i + 1 }));
		next = withTown(next, town, { ...seen, public: { ...seen.public, seats: numbered } });
	}
	for (const { from, seatId, to } of going) {
		const member = room.members.find((m) => m.seatId === seatId && (m.inTown ?? 0) === from);
		if (!member) continue;
		const id = member.memberId;
		const wrote = inTown(next, from).messages?.filter((m) => m.memberId === id) ?? [];
		next = withMessages(next, from, (all) => all.filter((m) => m.memberId !== id));
		next = withMessages(next, to, (all) => [...all, ...wrote].sort((a, b) => a.at - b.at));
		next = {
			...next,
			members: next.members.map((m) =>
				m.memberId === id ? placed({ ...m, game: room.townGames![to] }, to) : m
			)
		};
	}
	return next;
}

/**
 * Whoever has no seat sits down where their name is in a town that no Storyteller has open. A town
 * that is open has its board do it (room-seating.ts).
 */
export function seatByName(room: RoomState, open: ReadonlySet<number>): RoomState {
	if (!severalTowns(room)) return room;
	const free = room.townGames!.flatMap((game, town) => {
		if (open.has(town)) return [];
		const seen = inTown(room, town);
		const taken = new Set(seen.members.map((m) => m.seatId));
		const seats = seen.public?.seats.filter((s) => s.playerName && !taken.has(s.seatId)) ?? [];
		return seats.map(({ seatId, playerName }) => ({
			game,
			town,
			seatId,
			name: nameKey(playerName!)
		}));
	});
	if (!free.length) return room;
	let changed = false;
	const members = room.members.map((m) => {
		const at = m.seatId || !m.name ? -1 : free.findIndex((s) => s.name === nameKey(m.name!));
		if (at < 0) return m;
		changed = true;
		const [{ game, town, seatId }] = free.splice(at, 1);
		return placed({ ...m, seatId, game }, town);
	});
	return changed ? { ...room, members } : room;
}

type Messages = NonNullable<RoomState['messages']>;

function withMessages(
	room: RoomState,
	town: number,
	change: (all: Messages) => Messages
): RoomState {
	const { messages: before = [], ...seen } = inTown(room, town);
	const messages = change(before);
	if (messages.length === before.length) return room;
	return withTown(room, town, messages.length ? { ...seen, messages } : seen);
}
