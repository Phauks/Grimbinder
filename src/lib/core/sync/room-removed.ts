/**
 * Remove from room (plan J37, Trevor 2026-10-29): the Storyteller takes a phone out of the room
 * for the current game. It is turned away if it tries again, until the Storyteller lets it back
 * in or a new game starts. The Storyteller's Players lists who was removed, by name and look,
 * so "Let back in" has someone to show.
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { withoutLobbyMember } from './room-lobby.ts';
import { lookOf } from './room-look.ts';
import type { RoomMember, RoomState } from './room.ts';

/** A removed phone as the Storyteller last saw it; never a seat, which it no longer has. */
export type RemovedMember = Pick<RoomMember, 'memberId' | 'name' | 'avatar' | 'frame' | 'picture'>;

export function isRemoved(room: RoomState, memberId: string): boolean {
	return !!room.removed?.some((m) => m.memberId === memberId);
}

/** Takes the member out of the room for this game, with its seat, vote and ballot. */
export function removeMember(room: RoomState, memberId: string): RoomState {
	const member = room.members.find((m) => m.memberId === memberId);
	if (!member || isRemoved(room, memberId)) return room;
	// Their look, not the words on their profile, which may be why they were removed, flags or mark.
	const {
		flags: _g,
		nameColour: _c,
		showMark: _s,
		mark: _m,
		pronouns: _n,
		tagline: _t,
		details: _d,
		achievements: _h,
		...look
	} = lookOf(member);
	void [_g, _c, _s, _m, _n, _t, _d, _h];
	const removed: RemovedMember = {
		memberId,
		...(member.name === undefined ? {} : { name: member.name }),
		...look
	};
	return { ...withoutMember(room, memberId), removed: [...(room.removed ?? []), removed] };
}

/**
 * The phone left the room itself (Trevor, 2026-11-16: "a way to leave the game if they don't
 * want to be in it", so they don't stay on as a spectator): it goes with its seat, vote and
 * ballot, and isn't listed or turned away, so its code joins it again as a new phone. Its name goes
 * from the table too, unless the Storyteller `runs` the game now: then that is theirs to do.
 */
export function leaveRoom(room: RoomState, memberId: string, runs = false): RoomState {
	const member = room.members.find((m) => m.memberId === memberId);
	if (!member) return room;
	const left = withoutMember(room, memberId);
	if (runs || !left.public || member.seatId === undefined) return left;
	const seats = left.public.seats.map((seat) => {
		if (seat.seatId !== member.seatId) return seat;
		const { playerName: _gone, ...rest } = seat;
		void _gone;
		return rest;
	});
	return { ...left, public: { ...left.public, seats } };
}

function withoutMember(room: RoomState, memberId: string): RoomState {
	const next: RoomState = {
		...room,
		members: room.members.filter((m) => m.memberId !== memberId)
	};
	if (room.vote?.votes[memberId] !== undefined) {
		const { [memberId]: _gone, ...votes } = room.vote.votes;
		void _gone;
		next.vote = { ...room.vote, votes };
	}
	if (room.scriptVote?.ballots[memberId]) {
		const { [memberId]: _gone, ...ballots } = room.scriptVote.ballots;
		void _gone;
		next.scriptVote = { ...room.scriptVote, ballots };
	}
	return withoutLobbyMember(next);
}

/** Lets a removed phone join again; it comes back as a new phone with no seat. */
export function letBackIn(room: RoomState, memberId: string): RoomState {
	if (!isRemoved(room, memberId)) return room;
	const removed = room.removed!.filter((m) => m.memberId !== memberId);
	const { removed: _all, ...rest } = room;
	void _all;
	return removed.length ? { ...rest, removed } : rest;
}

/** A new game lets everyone back in: removal holds for one game only. */
export function withoutRemoved(room: RoomState): RoomState {
	if (!room.removed) return room;
	const { removed: _all, ...rest } = room;
	void _all;
	return rest;
}

/**
 * Header on a room's preview (`GET /api/room/<code>`) carrying `removedProbe`, so Join game turns
 * a removed phone away as the code is typed (Trevor, 2026-10-31: "it should show error before
 * you get to that screen"), and a device that was in an unfinished game hears that it is still
 * there (unfinished-game.ts). Never a query string, which the Worker's logs keep.
 */
export const REMOVED_PROBE_HEADER = 'X-Removed-Probe';

/**
 * Asks "was I removed?" without naming the phone: a hash of its member id and the room's code,
 * so the same phone looks different in every room.
 */
export function removedProbe(code: string, memberId: string): Promise<string> {
	return sha256Hex(`removed:${code}:${memberId}`);
}

/** Whether `probe` (from `removedProbe`) names a phone removed from room `code`. */
export async function isRemovedProbe(
	room: RoomState,
	code: string,
	probe: string | null | undefined
): Promise<boolean> {
	return probeNames(room.removed ?? [], code, probe);
}

/** Whether `probe` (from `removedProbe`) names one of `people` in room `code`. */
export async function probeNames(
	people: readonly { memberId: string }[],
	code: string,
	probe: string | null | undefined
): Promise<boolean> {
	if (!probe) return false;
	for (const m of people) if ((await removedProbe(code, m.memberId)) === probe) return true;
	return false;
}
