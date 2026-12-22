/**
 * New day: today's log closes into the past days and a fresh one starts. A note written
 * overnight for the new day (the Savant's information, set before Dawn: Trevor, 2026-11-06)
 * starts the new day's log instead.
 */
import type { DayEntry, Game } from '#lib/core/model/index.ts';

type Note = Extract<DayEntry, { kind: 'note' }>;

export function startDay(game: Game, at: number): Game {
	const isAhead = (e: DayEntry): e is Note => e.kind === 'note' && !!e.forComingDay;
	const ahead = game.today.entries.filter(isAhead);
	const ended = ahead.length
		? { ...game.today, entries: game.today.entries.filter((e) => !isAhead(e)) }
		: game.today;
	return {
		...game,
		today: {
			entries: ahead.map((note) => {
				const kept: Note = { ...note };
				delete kept.forComingDay;
				return kept;
			})
		},
		pastDays: [...game.pastDays, { ...ended, closedAt: at }]
	};
}

/**
 * Back to when `days` days had begun, the players and reminders as they are now: that day's log
 * is today's again, and the logs after it go.
 */
export function reopenDay(game: Game, days: number): Game {
	const log = game.pastDays[days];
	if (!log) return game;
	const today = { ...log };
	delete today.closedAt;
	return { ...game, today, pastDays: game.pastDays.slice(0, days) };
}
