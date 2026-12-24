/**
 * The numbers a game keeps for each player that only their own player is told, such as their
 * money (`playerStats` with `seen: 'player'`, Trevor, 2026-12-24: "Sometimes this info will be
 * public, other times it would not be"). The Storyteller's device sends every seat's beside the
 * table, never in it, and the room gives each player's device its own seat's alone. Those
 * everyone may see are in the table itself (`PublicSeat.stats`), and those only the Storyteller
 * may see never leave the Storyteller's device.
 */
import { MOST_STAT, MOST_STATS } from '#lib/core/data/ruleset/parts/playerStats.ts';
import type { SeatId } from '../model/index.ts';
import type { StatValues } from '../model/player-stats.ts';
import type { RoomMember, RoomState } from './room.ts';

/** Each seat's own stats, by seat. */
export type SeatStats = Record<SeatId, StatValues>;

/** A stat's id is short; anything longer isn't one. */
const LONGEST_ID = 64;

function parseValues(raw: unknown): StatValues | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const kept = Object.entries(raw)
		.slice(0, MOST_STATS)
		.filter(
			([id, n]) =>
				id.length <= LONGEST_ID && Number.isInteger(n) && n >= 0 && (n as number) <= MOST_STAT
		);
	return kept.length ? Object.fromEntries(kept) : undefined;
}

/** Keeps the stats the Storyteller's device sent with the table, or takes away those it had. */
export function withSeatStats(room: RoomState, raw: unknown): RoomState {
	const { seatStats: _was, ...rest } = room;
	void _was;
	if (typeof raw !== 'object' || raw === null) return rest;
	const sent = raw as Record<string, unknown>;
	const seats: SeatStats = {};
	for (const { seatId } of room.public?.seats ?? []) {
		const values = Object.hasOwn(sent, seatId) ? parseValues(sent[seatId]) : undefined;
		if (values) seats[seatId] = values;
	}
	return Object.keys(seats).length ? { ...rest, seatStats: seats } : rest;
}

/** What `me` has, for their own device; undefined for a spectator. */
export const statsOfMember = (
	room: RoomState,
	me: Pick<RoomMember, 'seatId'>
): StatValues | undefined => (me.seatId === undefined ? undefined : room.seatStats?.[me.seatId]);
