/**
 * A game whose rounds open with a day (Trevor, 2026-12-18: "although this game uses a day night
 * cycle, not all games may"): Start game begins Day 1, and each night shares the number of the
 * day before it, so the night after Day 1 is the game's first night.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { readGame } from '#lib/core/data/ruleset/read.ts';
import { dayName, nightName, startsWithDay } from '#lib/core/data/ruleset/round-names.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { gameNightNumber, opensWithDay } from './game-phase.ts';
import { tonight } from './night/board-steps.ts';
import { counterDay } from './reminders/counters.ts';
import { effectNight, stopsKillingTonight } from './reminders/reminder-effects.ts';
import { werewolfJson as werewolf } from '#lib/core/testing/games/index.ts';

const dayFirst = (() => {
	const read = readGame({
		...werewolf,
		rounds: {
			phases: [
				{ runs: 'day', name: 'Day {number}' },
				{ runs: 'night', name: 'Night {number}' }
			],
			nightOrder: { first: 'First night', other: 'Other nights' }
		}
	});
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.ruleset;
})();

/** A Clocktower scenario played under the day-first game's rounds. */
function opening() {
	const s = scenario(['barkeep', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw']);
	const { script } = s.game;
	const meta = { name: 'Day first', ...script.meta, game: dayFirst };
	return s.do({ type: 'ChangeScript', script: { ...script, meta } });
}

describe('rounds that open with a day', () => {
	it('is read from the game file, and Clocktower opens with a night', () => {
		expect(startsWithDay(dayFirst)).toBe(true);
		expect(startsWithDay(MAIN_GAME)).toBe(false);
		expect(opensWithDay(opening().game)).toBe(true);
	});

	it('starts Day 1 with no night before it, then plays the first night after it', () => {
		const start = opening().newDay();
		expect(start.game.pastDays).toHaveLength(1);
		// The night after Day 1 is Night 1, and its night order is the first night's.
		expect(gameNightNumber(start.game)).toBe(1);
		expect(tonight(start.game)).toBe('first');
		expect(counterDay(start.game, 'dusk')).toBe(1);
		const day2 = start.newDay();
		expect(gameNightNumber(day2.game)).toBe(2);
		expect(tonight(day2.game)).toBe('other');
		expect(counterDay(day2.game, 'dawn')).toBe(2);
	});

	it("picks a night's effect for the night it acts on", () => {
		const day1 = opening().newDay().game;
		// Picked on Day 1, an effect acts on Night 1; picked during Night 1, on Night 2.
		expect(effectNight(day1, false)).toBe(1);
		expect(effectNight(day1, true)).toBe(2);
		expect(stopsKillingTonight({ kind: 'no-kill', night: 1 }, day1)).toBe(true);
	});

	it('names its phases as the game file does', () => {
		expect([dayName(dayFirst, 1), nightName(dayFirst, 1)]).toEqual(['Day 1', 'Night 1']);
	});
});
