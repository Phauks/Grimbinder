/**
 * The night placement recommender (L74) checked against the main game's own night sheet, from
 * each character's ability text alone, as a homebrew character would be placed. Band fit: how
 * many characters' text picks the band the sheet puts them in. Leave-one-out: each is taken out
 * of the sheet and placed from the others. The numbers only tighten.
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	bandOf,
	MARKERS,
	placementReason,
	recommendPlacement,
	sheetBands,
	textSignature,
	type Night
} from './index.ts';

const data = testGameData();
const signatures = (night: Night) => {
	const cache = new Map<string, Set<string>>();
	return (id: string) => {
		const character = data.byId.get(id);
		if (!character) return undefined;
		if (!cache.has(id)) cache.set(id, textSignature(character.ability, character.type, night));
		return cache.get(id);
	};
};
const nameOf = (id: string) => data.byId.get(id)?.name ?? id;

function measure(night: Night) {
	const order = data.nightSheet[night];
	const signatureOf = signatures(night);
	const labels = sheetBands(order, night, signatureOf);
	let fit = 0;
	const offs: number[] = [];
	for (const [i, id] of order.entries()) {
		const mine = signatureOf(id);
		if (MARKERS.includes(id) || !mine) continue;
		if (bandOf(mine, night) === labels[i]) fit++;
		const rest = order.filter((other) => other !== id);
		const placed = recommendPlacement(mine, night, rest, signatureOf);
		if (placed) offs.push(Math.abs(placed.index - i));
	}
	offs.sort((a, b) => a - b);
	return {
		characters: offs.length,
		fit,
		medianOff: offs[offs.length >> 1],
		within5: offs.filter((o) => o <= 5).length
	};
}

describe('night placement from ability text', () => {
	// Measured on Last Orders, 2026-12-27; raise a floor or lower a ceiling when it gets better.
	const EXPECT = {
		firstNight: { fit: 67, medianOff: 8, within5: 39 },
		otherNight: { fit: 103, medianOff: 9, within5: 51 }
	};
	for (const night of ['firstNight', 'otherNight'] as const)
		it(`places every character by its ${night} sheet`, () => {
			const result = measure(night);
			expect(result.fit).toBeGreaterThanOrEqual(EXPECT[night].fit);
			expect(result.medianOff).toBeLessThanOrEqual(EXPECT[night].medianOff);
			expect(result.within5).toBeGreaterThanOrEqual(EXPECT[night].within5);
		});

	// An author may write "Pick 1 player" or "Select 1 player" where another says "choose a player".
	it.each([
		['Each night*, choose a player: they die.', 'Nights 2+: Pick 1 player: they die.'],
		[
			'Each night, choose a player: they are poisoned.',
			'Every night: Select 1 player. They are poisoned.'
		],
		['Each night, choose 2 players.', 'Every night: Pick 2 other players.'],
		['On your 1st night, choose a character.', 'Night 1: Pick a character.']
	])('reads "%s" and "%s" alike', (one, own) => {
		for (const night of ['firstNight', 'otherNight'] as const)
			expect([...textSignature(own, 'minion', night)].sort()).toEqual(
				[...textSignature(one, 'minion', night)].sort()
			);
	});

	// A homebrew protector, worded as the Deputy is.
	it('places a homebrew protector beside the Deputy, and says why', () => {
		const order = data.nightSheet.otherNight;
		const warden = textSignature(
			'Nights 2+: Pick 1 other player. The Beast cannot kill them tonight.',
			'townsfolk',
			'otherNight'
		);
		const placed = recommendPlacement(warden, 'otherNight', order, signatures('otherNight'));
		expect(placed?.band).toBe('impairs');
		expect(Math.abs(placed!.index - order.indexOf('deputy'))).toBeLessThanOrEqual(3);
		expect(placementReason(placed!, nameOf)).toMatch(
			/^Before the abilities it can poison, protect or take away, near the /
		);
	});
});
