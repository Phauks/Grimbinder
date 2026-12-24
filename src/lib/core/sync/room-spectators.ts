/**
 * Whether people may watch a room without a seat (Trevor, 2026-12-23: "Rooms should notify if
 * they allow non-playing spectators or not"; he picked A). Spectators are welcome until the
 * Storyteller turns them off. Off, a phone new to the room is turned away once it could only
 * watch: every seat at the table is taken, or the game has begun. Members already in the room
 * keep coming back, seat or not. Public games shows the choice on each game.
 */
import type { RoomState } from './room.ts';

/** Lets spectators in, or keeps new ones out; the same room when nothing changes. */
export function setSpectators(room: RoomState, allow: unknown): RoomState {
	if (allow === false) return room.noSpectators ? room : { ...room, noSpectators: true };
	if (allow !== true || !room.noSpectators) return room;
	const { noSpectators: _off, ...rest } = room;
	void _off;
	return rest;
}

/** Whether someone new could only watch: the game has begun, or no seat is open. */
export function onlyWatching(room: RoomState): boolean {
	const phase = room.public?.corner?.phase;
	if (phase && phase.kind !== 'setup') return true;
	const seats = room.public?.seats ?? [];
	if (seats.length === 0) return false;
	const taken = new Set(room.members.map((m) => m.seatId));
	return seats.every((s) => taken.has(s.seatId));
}

/** Whether the room turns `memberId` away as a spectator it doesn't allow. */
export function refusesSpectator(room: RoomState, memberId: string): boolean {
	if (!room.noSpectators) return false;
	if (room.members.some((m) => m.memberId === memberId)) return false;
	return onlyWatching(room);
}
