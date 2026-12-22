import { describe, expect, it } from 'vitest';
import { SeatPicks } from './seat-picks.svelte.ts';

describe('SeatPicks', () => {
	it('takes only what is offered, and drops the first pick past the most allowed', () => {
		const picks = new SeatPicks();
		picks.toggle(1);
		expect(picks.chosen).toEqual([]);
		picks.offer([1, 2, 3], 2);
		for (const at of [0, 1, 2, 3]) picks.toggle(at);
		expect(picks.chosen).toEqual([2, 3]);
		picks.toggle(2);
		expect(picks.chosen).toEqual([3]);
	});

	it('marks each seat only while something is offered', () => {
		const picks = new SeatPicks();
		expect(picks.seat(0)).toEqual({});
		const takeBack = picks.offer([1]);
		picks.toggle(1);
		expect(picks.seat(0)).toEqual({ picked: false, disabled: true });
		expect(picks.seat(1)).toEqual({ picked: true, disabled: false });
		takeBack();
		expect(picks.chosen).toEqual([]);
		expect(picks.seat(0)).toEqual({});
	});

	it('keeps the next turn’s offer when the last turn takes its own back', () => {
		const picks = new SeatPicks();
		const takeBack = picks.offer([1]);
		picks.offer([1]);
		picks.toggle(1);
		takeBack();
		expect(picks.offered).toEqual([1]);
		expect(picks.chosen).toEqual([1]);
	});

	it('goes back to the offer still standing when the newest is taken back', () => {
		// A narrower window: the turn is drawn under the ring, then its copy in the pane goes.
		const picks = new SeatPicks();
		picks.offer([1, 2], 2);
		const takeBack = picks.offer([1, 2], 2);
		takeBack();
		for (const at of [1, 2]) picks.toggle(at);
		expect(picks.chosen).toEqual([1, 2]);
	});
});
