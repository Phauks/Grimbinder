import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { SeatPlacing } from './seat-placing.svelte.ts';

/** A placing watching a Seating that `seating.on` turns on and off. */
function setup() {
	const seating = $state({ on: true });
	let placing!: SeatPlacing;
	const stop = $effect.root(() => {
		placing = new SeatPlacing(() => seating.on);
	});
	return { seating, placing, stop };
}

describe('SeatPlacing', () => {
	it("ends Seating's Add seat when Seating's Done is pressed", () => {
		const { seating, placing, stop } = setup();
		placing.start(() => {}, [], true);
		flushSync();
		expect(placing.active).toBe(true);
		seating.on = false;
		flushSync();
		expect(placing.active).toBe(false);
		stop();
	});

	it("keeps Add late player's seat waiting when Seating ends", () => {
		const { seating, placing, stop } = setup();
		placing.start(() => {}, [{ position: 2, name: 'Bo' }]);
		seating.on = false;
		flushSync();
		expect(placing.active).toBe(true);
		stop();
	});

	it('adds the seat at the spot tapped, once', () => {
		const { placing, stop } = setup();
		const added: number[] = [];
		placing.start((p) => added.push(p), [], true);
		placing.place(3);
		placing.place(4);
		expect(added).toEqual([3]);
		expect(placing.active).toBe(false);
		stop();
	});
});
