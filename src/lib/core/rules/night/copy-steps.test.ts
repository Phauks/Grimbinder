/**
 * A character in play more than once wakes once per player (Trevor, 2026-11-12), as the wiki
 * runs the Tumbleweed (Tumbleweed, How to Run);
 * The Posse's players share one step (The Posse, How to Run).
 */
import { describe, expect, it } from 'vitest';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { testGameCharacters, testGameData } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { stepHolders } from '#lib/core/rules/night/board-steps.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { sheetStepId, withCopySteps } from './copy-steps.ts';

const data = testGameData();

function steps(s: Scenario, night: Night = 'other') {
	const inPlay = s.game.seating.map((seat) => data.byId.get(s.game.seats[seat].characterId!)!);
	const order = nightOrder({ night, sheet: data.nightSheet, inPlay, players: inPlay.length });
	return withNightInfo(withCopySteps(order.steps, s.game, s.characters), s.game, s.characters);
}

describe('withCopySteps', () => {
	it('wakes each Tumbleweed on their own step, one after the other', () => {
		const s = scenario(['tumbleweed', 'tumbleweed', 'tumbleweed', 'outlaw', 'cardcounter']);
		const [a, b, c] = s.game.seating;
		const idiots = steps(s).filter((step) => step.character?.id === 'tumbleweed');
		expect(idiots.map((step) => step.id)).toEqual([
			`tumbleweed:copy:${a}`,
			`tumbleweed:copy:${b}`,
			`tumbleweed:copy:${c}`
		]);
		expect(idiots.map((step) => stepHolders(s.game, step, s.characters))).toEqual([[a], [b], [c]]);
		// Each copy keeps the sheet's place, for the night's order.
		expect(idiots.map(sheetStepId)).toEqual(['tumbleweed', 'tumbleweed', 'tumbleweed']);
		const all = steps(s).map((step) => step.id);
		expect(all.indexOf(`tumbleweed:copy:${b}`)).toBe(all.indexOf(`tumbleweed:copy:${a}`) + 1);
	});

	it('works out each copy’s answers for that player alone', () => {
		const s = scenario(['pianoplayer', 'pianoplayer', 'outlaw', 'cardcounter', 'apothecary']);
		const empaths = steps(s).filter((step) => step.character?.id === 'pianoplayer');
		expect(empaths).toHaveLength(2);
		for (const [i, step] of empaths.entries()) {
			const info = step.info;
			const asked =
				info?.kind === 'picker'
					? info.pickers.map((p) => p.seatId)
					: info?.kind === 'answer'
						? info.answers.map((a) => a.seatId)
						: [];
			expect(asked).toEqual([s.game.seating[i]]);
		}
	});

	it('keeps one step for a character played once', () => {
		const s = scenario(['pianoplayer', 'outlaw', 'cardcounter', 'apothecary', 'deputy']);
		expect(steps(s).filter((step) => step.character?.id === 'pianoplayer')).toEqual([
			expect.objectContaining({ id: 'pianoplayer' })
		]);
	});

	it('keeps one step for The Posse, which the Storyteller runs for all its players', () => {
		expect(rulesOf('theposse', testGameCharacters())?.oneNightStep).toBe(true);
		const s = scenario(['theposse', 'theposse', 'theposse', 'cardcounter', 'pianoplayer']);
		expect(
			steps(s)
				.filter((step) => step.character?.id === 'theposse')
				.map((x) => x.id)
		).toEqual(['theposse']);
	});
});
