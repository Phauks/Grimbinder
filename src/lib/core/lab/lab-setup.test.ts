import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import { placeLabSetup } from './lab-setup.ts';

// The Character Lab (M37) places the setup reminders a Storyteller would before Start game.

/** A repeatable stand-in for Math.random. */
const seeded = (seed = 1) => {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
};

describe('placeLabSetup', () => {
	// Card Reader
	it("puts the Card Reader's Red Herring on a good player", () => {
		for (const seed of [1, 2, 3, 4]) {
			const s = scenario(['cardreader', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);
			const placed = placeLabSetup(
				s.game,
				s.characters,
				({ seatId, reminder }) => s.do({ type: 'AddReminder', seatId, reminder }).game,
				seeded(seed)
			);
			const herring = placed.filter((p) => p.reminder.label === 'Red Herring');
			expect(herring).toHaveLength(1);
			const on = trueCharacter(s.game, herring[0].seatId, s.characters);
			expect(['cardreader', 'cardcounter', 'pianoplayer']).toContain(on);
		}
	});

	it('places nothing when no setup token is needed', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary']);
		const placed = placeLabSetup(s.game, s.characters, () => s.game);
		expect(placed).toEqual([]);
	});
});
