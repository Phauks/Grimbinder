/**
 * The stats a player's grim shows under each name (Trevor, 2026-12-24): those everyone may see,
 * on every seat, and on the player's own seat those only they may see as well, which the room
 * sends to their device alone. A Public Town shows only the first.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { shownStats, type SeatStat, type StatValues } from '#lib/core/model/player-stats.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
import type { StatsRoom } from '#lib/ui/seating/stats-room.ts';

export interface TownStatsInput {
	script: Parameters<typeof rulesetOf>[0];
	/** This device's own seat, and what only its player is told of it. */
	mine?: string;
	own?: StatValues;
	rootFont: number;
	/** Which seats have pronouns under the name (StatsRoom). */
	pronouns?: readonly boolean[];
}

/** Each seat's stats as this device may show them, and the room they take on the ring. */
export function townStats(
	seats: readonly PublicSeat[],
	{ script, mine, own, rootFont, pronouns }: TownStatsInput
): { shown: SeatStat[][]; room: StatsRoom } {
	const { playerStats } = rulesetOf(script);
	const shown = seats.map((seat) =>
		shownStats(playerStats, { ...seat.stats, ...(seat.seatId === mine ? own : {}) })
	);
	const { nameSize, nameOffset } = boardLooks.current;
	// The same room under every seat, so the ring stays even.
	const count = Math.max(0, ...shown.map((s) => s.length));
	return { shown, room: { count, nameSize, nameOffset, rootFont, pronouns } };
}
