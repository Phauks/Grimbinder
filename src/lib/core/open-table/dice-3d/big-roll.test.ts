import { describe, expect, it } from 'vitest';
import { DIE_SIDES, type DieSides } from '../live-parts.ts';
import { bigPlaces, bigTurn, squareTurn, SWELL } from './big-roll.ts';
import { solidOf, turned, upAt, type Turn } from './solids.ts';
import { radiusOf } from './table-throw.ts';

const ROOMS = [
	{ width: 390, height: 420 },
	{ width: 1100, height: 600 },
	{ width: 700, height: 180 }
];
/** How far two turns are apart, in radians. */
const apart = (a: Turn, b: Turn) =>
	2 * Math.acos(Math.min(1, Math.abs(a.reduce((sum, part, i) => sum + part * b[i], 0))));

describe('a Big roll', () => {
	it('has every die in a place no other can reach, and all of it in the room', () => {
		for (const room of ROOMS)
			for (let count = 1; count <= 40; count++) {
				const sides = Array.from({ length: count }, (_, i): DieSides => DIE_SIDES[(i * 3) % 7]);
				const { places, width } = bigPlaces(sides, room);
				const reach = sides.map((of) => radiusOf({ sides: of, width }) * (1 + SWELL));
				places.forEach((a, i) => {
					expect(Math.min(a.x, room.width - a.x)).toBeGreaterThan(reach[i]);
					expect(Math.min(a.y, room.height - a.y)).toBeGreaterThan(reach[i]);
					places
						.slice(0, i)
						.forEach((b, j) =>
							expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(reach[i] + reach[j])
						);
				});
			}
	});

	it('starts and stops square, on the side it had and the side picked', () => {
		for (const sides of DIE_SIDES)
			for (let seed = 0; seed < 20; seed++) {
				const roll = { sides, from: seed % sides, to: (seed * 7 + 1) % sides, seed };
				expect(apart(bigTurn(roll, 0), squareTurn(sides, roll.from))).toBeLessThan(1e-3);
				expect(apart(bigTurn(roll, 1), squareTurn(sides, roll.to))).toBeLessThan(1e-3);
				if (sides !== 4) expect(upAt(sides, bigTurn(roll, 1)).up).toBe(roll.to);
			}
	});

	it('has the corner rolled on top of a die of four, level with two others', () => {
		for (let up = 0; up < 4; up++) {
			const at = solidOf(4).corners.map((corner) => turned(corner, squareTurn(4, up)));
			expect(at[up][1]).toBeCloseTo(Math.max(...at.map(([, y]) => y)));
			expect(at[up][0]).toBeCloseTo(0);
			expect(at.filter(([, , z]) => Math.abs(z - at[up][2]) < 1e-4)).toHaveLength(3);
		}
	});

	it('never jumps, and slows down to a stop', () => {
		const roll = { sides: 20 as const, from: 19, to: 4, seed: 5 };
		const steps = Array.from({ length: 401 }, (_, i) => bigTurn(roll, i / 400));
		const moves = steps.slice(1).map((turn, i) => apart(steps[i], turn));
		expect(Math.max(...moves)).toBeLessThan(0.6);
		expect(moves.at(-1)).toBeLessThan(0.01);
		expect(turned([0, 0, 1], steps[200])[2]).not.toBe(1);
	});
});
