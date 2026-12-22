/**
 * The game as it stood just after each "New day", oldest first, from the game's log: what
 * the Savant generator compares to say what changed overnight or since the start
 * (`core/rules/savant/savant.ts`). Entries after the cursor (undone) are left out.
 */
import type { Game } from '#lib/core/model/types.ts';
import type { GameLog } from './log.ts';
import { daysAfter } from '#lib/core/rules/dawns.ts';
import { applyEvents } from './reducer.ts';
import { appliedEntries } from './applied-entries.ts';

export function dawnGames(log: GameLog): Game[] {
	const out: Game[] = [];
	let game: Game | undefined;
	for (const entry of appliedEntries(log)) {
		game = applyEvents(game, entry.events);
		for (const event of entry.events) {
			const days = daysAfter(out.length, event);
			if (game && days > out.length) out.push(game);
			else out.length = days;
		}
	}
	return out;
}

/**
 * The game as the coming New day will leave it, during the night: what the Savant's
 * information, set before Dawn (Trevor, 2026-11-06), is worked out from and saved into.
 * `at` stands in for the time the day will start.
 */
export function dayAhead(game: Game, at = 0): Game {
	return applyEvents(game, [{ type: 'DayStarted', at }]) ?? game;
}
