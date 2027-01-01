import { describe, expect, it } from 'vitest';
import { headingFrom, headingOf, liesDown, quarterOf, seenFromFar } from './lying.ts';

const near = { Name: 'HandTrigger', Transform: { posZ: -15, rotY: 0 } };
const far = { Name: 'HandTrigger', Transform: { posZ: 15, rotY: 180 } };
const aside = { Name: 'HandTrigger', Transform: { posX: 30, posZ: 2, rotY: 270 } };

describe('which way things lie', () => {
	it('is on its face half way round either axis, and not round both', () => {
		expect(liesDown({ x: 0, z: 180 })).toBe(true);
		expect(liesDown({ x: 180, z: 0 })).toBe(true);
		expect(liesDown({ x: 180, z: 180 })).toBe(false);
		expect(headingOf({ x: 180, y: 0 })).toBe(180);
		expect(headingOf({ x: 359.9, y: 90 })).toBe(90);
	});

	it('comes back from a quarter turn, seen from either side', () => {
		for (const quarter of [0, 1, 2, 3])
			for (const side of [true, false])
				expect(quarterOf(headingFrom(quarter, side), side)).toBe(quarter);
	});

	it('is seen from the far side only when nearly everyone sits there', () => {
		const seen = (...ObjectStates: object[]) => seenFromFar({ ObjectStates });
		expect(seen()).toBe(false);
		expect(seen(far, far, aside)).toBe(true);
		expect(seen(far, far, near, near)).toBe(false);
		expect(seen(far, far, far, near, near)).toBe(false);
	});
});
