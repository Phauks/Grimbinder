/**
 * Counting pairs of neighbours when a player may misregister: they may register differently
 * for each pair they are part of, since each pair is detected on its own.
 * - Card Counter (Example 4: a Loner between the Outlaw and the
 *   Apothecary counts as evil for one pair and good for the other, so the Card Counter learns 1)
 * - Loner and /Peeping Tom (the Storyteller chooses each
 *   time the alignment is detected, even differently in the same night)
 * - Piano Player (two neighbours, each counted once: one
 *   registration each, so nothing changes there)
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { abnormalCauses, infoPicker, isAllowed, isTruthful } from './picker.ts';

describe('Card Counter: a misregistering player in two pairs', () => {
	it('Example 4: a Loner between the Outlaw and the Apothecary allows 0, 1 or 2', () => {
		const s = scenario(['cardcounter', 'outlaw', 'loner', 'apothecary', 'deputy']);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.range).toEqual({ truth: 0, possible: [0, 1, 2] });
		expect(isTruthful(picker, { seats: [], number: 0 })).toBe(true);
		expect(isAllowed(picker, { seats: [], number: 1 })).toBe(true);
		expect(isTruthful(picker, { seats: [], number: 1 })).toBe(false);
		expect(isAllowed(picker, { seats: [], number: 3 })).toBe(false);
	});

	it('the mixed answer relies on the Loner misregistering, for the Auditor', () => {
		const s = scenario(['cardcounter', 'outlaw', 'loner', 'apothecary', 'deputy']);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		const one = picker.options.find((o) => o.number === 1);
		expect(one?.registered).toEqual([s.seat('loner')]);
		expect(abnormalCauses(picker, { seats: [], number: 1 })).not.toEqual([]);
	});

	it('a Peeping Tom between the Outlaw and a good player allows 0 or 1', () => {
		// The Peeping Tom page's example: the Peeping Tom counts as evil for the Card Counter.
		const s = scenario(['cardcounter', 'outlaw', 'peepingtom', 'deputy', 'pianoplayer']);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.range).toEqual({ truth: 1, possible: [0, 1] });
	});

	it('a Peeping Tom between two evil players allows 0, 1 or 2', () => {
		const s = scenario(['cardcounter', 'outlaw', 'peepingtom', 'apothecary', 'deputy']);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.range).toEqual({ truth: 2, possible: [0, 1, 2] });
	});

	it('a Loner with one evil neighbour still allows only 0 or 1', () => {
		const s = scenario(['cardcounter', 'outlaw', 'loner', 'deputy', 'pianoplayer']);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.range).toEqual({ truth: 0, possible: [0, 1] });
	});

	it('a poisoned Loner registers truly in every pair', () => {
		const s = scenario(['cardcounter', 'outlaw', 'loner', 'apothecary', 'deputy']).poisoned(
			'loner'
		);
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.range).toEqual({ truth: 0, possible: [0] });
	});
});

describe('Piano Player: each neighbour counted once', () => {
	it('a Loner beside the Outlaw allows 1 or 2, as before', () => {
		const s = scenario(['pianoplayer', 'loner', 'deputy', 'cardcounter', 'outlaw']);
		const picker = infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters)!;
		expect(picker.range).toEqual({ truth: 1, possible: [1, 2] });
	});
});
