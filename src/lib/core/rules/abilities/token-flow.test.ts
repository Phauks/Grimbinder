/**
 * Tokens that take each other's place (Trevor, 2026-11-06: "placing has should request taking
 * mad off").
 *
 * Wiki: Understudy,
 * Two-Gun Devil, Rattlesnake
 */
import { describe, expect, it } from 'vitest';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { replacedByFlow } from './token-flow.ts';

/** The labels the latest `label` of `characterId` on `on` takes the place of. */
const replaced = (s: Scenario, on: string, characterId: string, label: string) => {
	const seatId = s.seat(on);
	const placed = s.game.seats[seatId].reminders.filter(
		(r) => r.characterId === characterId && r.label === label
	);
	return replacedByFlow(s.game, seatId, placed[placed.length - 1], s.characters).map(
		(r) => r.label
	);
};

describe('replacedByFlow', () => {
	it("takes the Understudy's Mad off when Has Ability goes on", () => {
		const s = scenario(['understudy', 'deputy', 'cardcounter', 'outlaw', 'apothecary'])
			.reminder('deputy', 'understudy', 'Bluffing')
			.dies('deputy', 'execution')
			.reminder('deputy', 'understudy', 'Has Ability');
		expect(replaced(s, 'deputy', 'understudy', 'Has Ability')).toEqual(['Bluffing']);
	});

	it("takes the Two-Gun Devil's Dead off when Alive goes on", () => {
		const s = scenario(['twogundevil', 'deputy', 'cardcounter', 'pianoplayer', 'apothecary'])
			.reminder('deputy', 'twogundevil', 'Dead')
			.reminder('deputy', 'twogundevil', 'Alive');
		expect(replaced(s, 'deputy', 'twogundevil', 'Alive')).toEqual(['Dead']);
	});

	it("takes the Rattlesnake's Poisoned off when Dead goes on", () => {
		const s = scenario(['rattlesnake', 'deputy', 'cardcounter', 'pianoplayer', 'apothecary'])
			.reminder('deputy', 'rattlesnake', 'Poisoned')
			.reminder('deputy', 'rattlesnake', 'Dead');
		expect(replaced(s, 'deputy', 'rattlesnake', 'Dead')).toEqual(['Poisoned']);
	});

	it('takes nothing off for the first token, or from another player', () => {
		const s = scenario(['rattlesnake', 'deputy', 'cardcounter', 'pianoplayer', 'apothecary'])
			.reminder('deputy', 'rattlesnake', 'Poisoned')
			.reminder('cardcounter', 'rattlesnake', 'Dead');
		expect(replaced(s, 'cardcounter', 'rattlesnake', 'Dead')).toEqual([]);
		expect(replaced(s, 'deputy', 'rattlesnake', 'Poisoned')).toEqual([]);
	});
});
