/**
 * The numbers the game keeps for each player (`playerStats`, Trevor, 2026-12-24), changed by the
 * Storyteller: one player's or many at once, as one step to undo. A player who runs out of a stat
 * that ends them dies in the same step; giving some back never brings them to life, which stays the
 * Storyteller's to do.
 */
import { playerStatsOf, statOf, statsGained, withinStat } from '#lib/core/model/player-stats.ts';
import type { GameEvent } from '../events.ts';
import { deathEvent, endingOnDeath, refuse, seatOf, type Deciders } from './shared.ts';

/** What players gain as each day or night begins. */
export const gainedStats = (...asked: Parameters<typeof statsGained>): GameEvent[] =>
	statsGained(...asked).map((change) => ({ type: 'StatSet', ...change }));

export const PLAYER_STATS_DECIDERS: Deciders<'SetStats'> = {
	SetStats(game, command, ctx, warn) {
		const stats = new Map(playerStatsOf(game).map((stat) => [stat.id, stat]));
		const events: GameEvent[] = [];
		const dying = new Set<string>();
		for (const change of command.changes) {
			const seat = seatOf(game, change.seatId);
			const stat = stats.get(change.stat) ?? refuse('unknown-stat', 'the game keeps no such stat');
			if (!Number.isInteger(change.value)) refuse('invalid-stat', 'a stat is a whole number');
			const value = withinStat(stat, change.value);
			const was = statOf(seat, stat);
			if (value === was) continue;
			events.push({ type: 'StatSet', seatId: seat.seatId, stat: stat.id, value });
			if (value === 0 && stat.atZero === 'die' && !seat.dead) dying.add(seat.seatId);
		}
		if (events.length === 0) warn('no-change', 'the stats are unchanged');
		for (const seatId of game.seating) {
			if (!dying.has(seatId)) continue;
			events.push(deathEvent(game, seatId, 'other', ctx), ...endingOnDeath(game, seatId, ctx));
		}
		return events;
	}
};
