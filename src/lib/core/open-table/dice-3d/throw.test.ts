import { describe, expect, it } from 'vitest';
import { DIE_SIDES, type DieSides } from '../live-parts.ts';
import { TABLE_SIZE } from '../pieces.ts';
import { lyingTurn, solidOf, turned, upAt } from './solids.ts';
import { endOf, lieOf, radiusOf, throwTogether, type TableDie } from './table-throw.ts';
import { worstOverlap } from './throw.ts';

const TRAY = { left: 52, top: 31, width: 56, height: 38 };
const diceOf = (kinds: readonly DieSides[], roll: number, tray?: typeof TRAY): TableDie[] =>
	kinds.map((sides, i) => ({
		id: `die-${i}`,
		sides,
		up: (roll * 7 + i) % sides,
		rolls: roll,
		x: 60 + (i % 5) * 9,
		y: 40 + Math.floor(i / 5) * 9,
		width: 7,
		turn: 0,
		...(tray && { tray })
	}));
/** How they lay before this roll. */
const before = (die: TableDie) => lieOf({ ...die, up: 0, rolls: die.rolls - 1 });

describe('the solid of each die', () => {
	it.each(DIE_SIDES)('of %i has every side once, opposite ones making one more', (sides) => {
		const { ups } = solidOf(sides);
		expect(ups).toHaveLength(sides);
		for (let up = 0; up < sides; up++) {
			expect(upAt(sides, lyingTurn(sides, up)).up).toBe(up);
			if (sides === 4) continue;
			const under = ups.findIndex((way) =>
				way.every((part, i) => Math.abs(part + ups[up][i]) < 1e-6)
			);
			expect(up + under + 2).toBe(sides + 1);
		}
		// Every turn of it on itself leaves its sides where sides are.
		for (const turn of solidOf(sides).turns)
			expect(
				ups.some((way) => turned(ups[0], turn).every((part, i) => Math.abs(part - way[i]) < 1e-3))
			).toBe(true);
	});
});

describe('a throw of dice', () => {
	const FIVE = Array<DieSides>(5).fill(6);
	const EACH: DieSides[] = [4, 6, 8, 10, 12, 20];
	it.each([
		['five on the table', FIVE, undefined],
		['one of each on the table', EACH, undefined],
		['five in a tray', FIVE, TRAY],
		['one of each in a tray', EACH, TRAY],
		['ten in a tray', Array<DieSides>(10).fill(6), TRAY]
	])(
		'of %s ends flat with the side the room picked, never through another',
		(_, kinds, tray) => {
			for (let roll = 1; roll <= 4; roll++) {
				const dice = diceOf(kinds, roll, tray);
				const flights = throwTogether(dice, dice, before, TABLE_SIZE);
				flights.forEach(({ turns, places, steps }, i) => {
					const [x, y, z, w] = turns.slice(-4);
					expect(upAt(dice[i].sides, [x, y, z, w]).up).toBe(dice[i].up);
					const low = lieOf(dice[i]).place[2];
					expect(Math.abs(places[steps * 3 - 1] - low)).toBeLessThan(0.15 * radiusOf(dice[i]));
					const end = endOf(flights[i]);
					const room = tray ?? { left: 0, top: 0, ...TABLE_SIZE };
					expect(end.x).toBeGreaterThan(room.left);
					expect(end.x).toBeLessThan(room.left + room.width);
					expect(end.y).toBeGreaterThan(room.top);
					expect(end.y).toBeLessThan(room.top + room.height);
					// Thrown over the table, it stays near.
					if (!tray) expect(Math.hypot(end.x - dice[i].x, end.y - dice[i].y)).toBeLessThan(45);
				});
				// Trevor, 2027-01-01: "Your dice animations can go through each other".
				const lowered = dice.map((die) => ({ ...before(die), up: die.up, home: die }));
				expect(worstOverlap({ flights, steps: flights[0].steps }, lowered)).toBeLessThan(0.2);
			}
			// Ten dice against each other are a lot to work out on a busy machine.
		},
		30_000
	);

	it('goes one way on its own, slowing down, and never comes back', () => {
		for (const sides of DIE_SIDES)
			for (let roll = 1; roll <= 6; roll++) {
				const die = { ...diceOf([sides], roll)[0], x: 80, y: 50 };
				const [{ places, steps }] = throwTogether([die], [die], before, TABLE_SIZE);
				const at = (step: number) => [places[step * 3], places[step * 3 + 1]];
				const [[x, y], [setX, setY]] = [at(0), at(15)];
				const off = Math.hypot(setX - x, setY - y);
				const along = (step: number) =>
					((at(step)[0] - x) * (setX - x) + (at(step)[1] - y) * (setY - y)) / off;
				let furthest = 0;
				for (let step = 0; step < steps; step++) {
					furthest = Math.max(furthest, along(step));
					// It may rock back onto its side, by less than its own width.
					expect(furthest - along(step)).toBeLessThan(die.width * 0.75);
				}
			}
	});

	it('tosses each where it lies when there are too many to work out together', () => {
		const dice = diceOf(Array<DieSides>(20).fill(6), 3, TRAY);
		const flights = throwTogether(dice, dice, before, TABLE_SIZE);
		flights.forEach((flight) => {
			const die = dice.find(({ id }) => id === flight.id)!;
			const [x, y, z, w] = flight.turns.slice(-4);
			expect(upAt(6, [x, y, z, w]).up).toBe(die.up);
			expect(Math.hypot(endOf(flight).x - die.x, endOf(flight).y - die.y)).toBeLessThan(0.1);
			expect(Math.max(...flight.places.filter((_, at) => at % 3 === 2))).toBeGreaterThan(7);
		});
		const lowered = flights.map(({ id }) => {
			const die = dice.find((one) => one.id === id)!;
			return { ...before(die), up: die.up, home: die };
		});
		expect(worstOverlap({ flights, steps: flights[0].steps }, lowered)).toBeLessThan(0.2);
	});

	it('is the same on every device, and goes round the dice that lie there', () => {
		const dice = diceOf(FIVE, 2);
		const picked = dice.slice(1, 3);
		const thrown = throwTogether(picked, dice, before, TABLE_SIZE);
		expect(throwTogether([...picked].reverse(), [...dice].reverse(), before, TABLE_SIZE)).toEqual(
			thrown
		);
		const lying = [dice[0], dice[3], dice[4]].map(before);
		const lowered = picked.map((die) => ({ ...before(die), up: die.up, home: die }));
		expect(worstOverlap({ flights: thrown, steps: thrown[0].steps }, lowered, lying)).toBeLessThan(
			0.2
		);
	});
});
