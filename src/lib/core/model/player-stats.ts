/**
 * The numbers a game keeps for each player (its `playerStats` part, Trevor, 2026-12-24): what
 * each seat has now, and who may be told. A seat holds only what has changed (`Seat.stats`), so a
 * player who joins late starts with what everyone started with.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { Game, Seat, SeatId } from './types.ts';

export type PlayerStat = Ruleset['playerStats'][number];
/** What a player has of each stat, by the stat's id. */
export type StatValues = Readonly<Record<string, number>>;
/** One player's stat set to a number. */
export interface StatChange {
	seatId: SeatId;
	stat: string;
	value: number;
}

export const playerStatsOf = (game: Pick<Game, 'script'>): readonly PlayerStat[] =>
	rulesetOf(game.script).playerStats;

/** `value` within what the stat may be. */
export const withinStat = (stat: Pick<PlayerStat, 'most'>, value: number): number =>
	Math.min(stat.most, Math.max(0, value));

/** What the seat's player has of `stat`; within it, should the game's file have changed since. */
export const statOf = (seat: Pick<Seat, 'stats'>, stat: PlayerStat): number =>
	withinStat(stat, seat.stats?.[stat.id] ?? stat.start);

/** The seat's stats that `seen` may be told, or nothing when the game has none of those. */
export function statValues(
	game: Pick<Game, 'script'>,
	seat: Pick<Seat, 'stats'>,
	seen: PlayerStat['seen']
): StatValues | undefined {
	const told = playerStatsOf(game).filter((stat) => stat.seen === seen);
	return told.length
		? Object.fromEntries(told.map((stat) => [stat.id, statOf(seat, stat)]))
		: undefined;
}

/** Every seat's stats that only its own player is told, for that player's device alone. */
export function ownStats(game: Game): Record<SeatId, StatValues> | undefined {
	const seats = game.seating.flatMap((seatId) => {
		const own = game.seats[seatId] && statValues(game, game.seats[seatId], 'player');
		return own ? [[seatId, own] as const] : [];
	});
	return seats.length ? Object.fromEntries(seats) : undefined;
}

/** `by` more (or fewer) of `stat` for every player in play, leaving out those it doesn't change. */
export function changeForEveryone(game: Game, stat: PlayerStat, by: number): StatChange[] {
	return changesFor(game, stat, by, () => true);
}

/** What every living player gains as a day or a night starts. */
export function statsGained(game: Game, when: 'eachDay' | 'eachNight'): StatChange[] {
	return playerStatsOf(game).flatMap((stat) =>
		changesFor(game, stat, stat[when] ?? 0, (seat) => !seat.dead)
	);
}

function changesFor(
	game: Game,
	stat: PlayerStat,
	by: number,
	counts: (seat: Seat) => boolean
): StatChange[] {
	return game.seating.flatMap((seatId) => {
		const seat = game.seats[seatId];
		if (!seat || seat.notInPlay || !counts(seat)) return [];
		const value = withinStat(stat, statOf(seat, stat) + by);
		return value === statOf(seat, stat) ? [] : [{ seatId, stat: stat.id, value }];
	});
}

/** A stat as a seat shows it. */
export interface SeatStat extends Pick<PlayerStat, 'id' | 'name' | 'icon'> {
	value: number;
}

/** What to draw of `values`: the stats among them that this game has, in the game's order. */
export function shownStats(stats: readonly PlayerStat[], values: StatValues): SeatStat[] {
	return stats.flatMap((stat) => {
		const value = values[stat.id];
		if (value === undefined) return [];
		return [{ id: stat.id, name: stat.name, icon: stat.icon, value: withinStat(stat, value) }];
	});
}

/** Every stat of the seat's, for the Storyteller. */
export const seatStats = (game: Pick<Game, 'script'>, seat: Pick<Seat, 'stats'>): SeatStat[] =>
	playerStatsOf(game).map((stat) => ({
		id: stat.id,
		name: stat.name,
		icon: stat.icon,
		value: statOf(seat, stat)
	}));
