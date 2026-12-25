/**
 * Where a phone asks to sit (plan J38), made on the Storyteller's board as ordinary commands,
 * so each is in History and can be undone. The board stays the Storyteller's: a move that no
 * longer fits (the seat it named is gone, the open seat was taken) changes nothing. A phone
 * moving its seat to a place (Trevor, 2026-10-31) changes where the board draws it, through
 * `place`, as the Storyteller's own drag does when arranging.
 */
import type { ClientMessage, RoomMember, SitWish } from '#lib/core/sync/room.ts';
import { ownSeat, placedSeat, sitCommands } from '#lib/core/sync/room-seating-open.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

/** Where the open board draws its seats (its seat layout, in % of the board). */
export interface BoardPlaces {
	/** Draws a seat at a point. */
	place(seatId: SeatId, point: { x: number; y: number }): void;
	/** Two seats trade the places they are drawn at, hand-placed spots and gaps (swapPlaces). */
	swap(a: SeatId, b: SeatId): void;
}

let open: { gameId: string; places: BoardPlaces } | undefined;

/** The board open on this device, for a phone moving its seat (GrimoirePage). */
export function openBoardPlaces(gameId: string, places: BoardPlaces): void {
	open = { gameId, places };
}

/** Where the board of `game` draws its seats, while it is the board open on this device. */
export function boardPlaces(game: OpenGame): BoardPlaces | undefined {
	return open?.gameId === game.game.gameId ? open.places : undefined;
}

export function grantSit(
	game: OpenGame,
	members: readonly RoomMember[],
	wish: SitWish,
	places?: BoardPlaces
): void {
	const name = members.find((m) => m.memberId === wish.memberId)?.name;
	if (!name) return;
	const { seating, seats } = game.game;
	if (wish.leave) {
		// Their seat loses their name, as an undoable rename, and is open again.
		const own = ownSeat(seating, seats, name);
		if (own) game.run({ type: 'RenameSeat', seatId: own });
		return;
	}
	if (wish.place) {
		const seat = places && placedSeat(seating, seats, name);
		if (!seat) return;
		for (const command of seat.commands) if (!game.run(command).ok) return;
		places.place(seat.seatId, wish.place);
		return;
	}
	const own = ownSeat(seating, seats, name);
	const commands = sitCommands(seating, seats, name, wish);
	for (const command of commands) if (!game.run(command).ok) return;
	// Taking a seat's place takes where it is drawn too, so a seat placed by hand is not left
	// behind (the Storyteller's own drop onto a seat swaps places the same way).
	if (wish.onto && own && commands.length) places?.swap(own, wish.onto);
}

/** Whoever sends the room what the device that runs it asks. */
interface RoomSender {
	send(message: ClientMessage): boolean;
}

/**
 * Takes a phone out of the room: blocked, it can't come back this game until it is let in (plan
 * J37); otherwise its code joins it again, as a new phone. False when offline: nothing changes.
 */
export function putOut(host: RoomSender, memberId: string, block: boolean): boolean {
	if (!host.send({ type: 'remove', memberId })) return false;
	if (!block) host.send({ type: 'let-back-in', memberId });
	return true;
}

/**
 * Removes a phone from the room (`putOut`) and from the game. Its seat on the board loses the
 * player's name, as an undoable rename, so Unblock never seats it there again by name (Trevor,
 * 2026-10-31: "they have to rejoin all over again"). False when offline: nothing changes.
 */
export function removeFromRoom(
	host: RoomSender & { members: readonly RoomMember[] },
	game: OpenGame,
	memberId: string,
	block: boolean
): boolean {
	const seatId = host.members.find((m) => m.memberId === memberId)?.seatId;
	if (!putOut(host, memberId, block)) return false;
	if (seatId && game.game.seats[seatId]?.playerName) game.run({ type: 'RenameSeat', seatId });
	return true;
}

/**
 * Puts each seated player's name, avatar and frame on their seat (plan R6). Only a change is
 * applied: a seat the Storyteller has since changed back (by renaming or undoing) stays as it
 * is until the player changes it again or moves seat.
 */
function applySeats(
	game: OpenGame,
	before: readonly RoomMember[],
	after: readonly RoomMember[]
): void {
	const look = (m: RoomMember) => `${m.seatId}|${m.avatar ?? ''}|${m.frame ?? ''}`;
	const was: Record<string, RoomMember> = Object.fromEntries(before.map((m) => [m.memberId, m]));
	for (const member of after) {
		const seat = member.seatId && game.game.seats[member.seatId];
		if (!seat) continue;
		const old = was[member.memberId] as RoomMember | undefined;
		const renamed = !!old && old.seatId === member.seatId && old.name !== member.name;
		if (renamed && member.name && seat.playerName !== member.name) {
			game.run({ type: 'RenameSeat', seatId: seat.seatId, playerName: member.name });
		}
		if (old && look(old) === look(member)) continue;
		if (seat.avatar === member.avatar && seat.frame === member.frame) continue;
		game.run({
			type: 'SetSeatLook',
			seatId: seat.seatId,
			...(member.avatar ? { avatar: member.avatar } : {}),
			...(member.frame ? { frame: member.frame } : {})
		});
	}
}

/**
 * The phones' looks on their way to the board. The room says each once, sometimes before this
 * device has loaded the game, so what changed waits here until a game is on the table.
 */
export class SeatedPhones {
	#applied: readonly RoomMember[] = [];

	/** Called with every answer from the room and with every game put on the table. */
	apply(game: OpenGame | undefined, members: readonly RoomMember[]): void {
		if (!game) return;
		const before = this.#applied;
		this.#applied = members;
		applySeats(game, before, members);
	}
}
