/**
 * Whose flags (core/profile/flags.ts) a device in the room is sent. A flag can say something
 * personal, so it goes to the people playing and nobody else: a seated player gets every seated
 * player's and the Storyteller's, and the Storyteller's device its players'. A spectator and a
 * Public Town display get none, so nothing a stranger or a shared screen shows has one. Kept
 * apart from the profile words and the public table, which both of those are sent.
 */
import type { SeatId } from '../model/index.ts';
import { parseShownFlags, type ShownFlags } from '../profile/flags.ts';
import type { RoomMember, RoomState } from './room.ts';

/** The flags at the table, for a seated player's phone. */
export interface TableFlags {
	seats: Partial<Record<SeatId, ShownFlags>>;
	storyteller?: ShownFlags;
}

/** The table's flags as `me` may see them; undefined for a spectator, or when nobody shows any. */
export function tableFlags(
	room: RoomState,
	me: Pick<RoomMember, 'seatId'>
): TableFlags | undefined {
	if (me.seatId === undefined) return undefined;
	const seats: TableFlags['seats'] = {};
	for (const { seatId, flags } of room.members) if (seatId && flags) seats[seatId] = flags;
	const storyteller = room.storytellerFlags;
	if (!storyteller && !Object.keys(seats).length) return undefined;
	return { seats, ...(storyteller ? { storyteller } : {}) };
}

/** Keeps the flags the Storyteller's device sent with the table, or takes away what they had. */
export function withStorytellerFlags(room: RoomState, raw: unknown): RoomState {
	const { storytellerFlags: _was, ...rest } = room;
	void _was;
	const flags = parseShownFlags(raw);
	return flags ? { ...rest, storytellerFlags: flags } : rest;
}
