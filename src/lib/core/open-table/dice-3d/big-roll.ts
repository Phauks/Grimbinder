/**
 * A Big roll: dice close up in front of the table, each in a place of its own. They start square to
 * whoever looks, spin there and stop square on the sides the room picked. Nothing is thrown, and
 * each place is wider than its die from corner to corner, so no two can ever touch (Trevor,
 * 2027-01-01: "Big and tray are separate states").
 */
import type { DieSides } from '../live-parts.ts';
import type { Size } from '../pieces.ts';
import {
	after,
	between,
	lyingTurn,
	middleOf,
	plus,
	solidOf,
	turnBetween,
	unit,
	type Turn,
	type Vector
} from './solids.ts';
import { radiusOf } from './table-throw.ts';
import { chances } from './throw.ts';

/** How long each part of it takes, in milliseconds: coming up, spinning, being read and going. */
export const BIG_MS = { come: 220, spin: 1_900, read: 1_300, go: 220 } as const;
/** How often each turns right round. */
const SPINS = 6;
/** How much a die swells as it stops, and how long for. */
export const SWELL = 0.1;
/** Kept free round every die as it spins at its widest, of that width. */
const CLEAR = 1.16;
/** The most of the room one die takes. */
const LARGEST = 0.46;

export interface BigPlace {
	x: number;
	y: number;
}

/** Where the middle of each goes in this room, in rows, and how wide they all are. */
export function bigPlaces(
	sides: readonly DieSides[],
	room: Size
): { places: BigPlace[]; width: number; cell: number } {
	const reach = 2 * Math.max(...sides.map((of) => radiusOf({ sides: of, width: 1 })));
	const count = sides.length;
	const fits = (columns: number) =>
		Math.min(room.width / columns, room.height / Math.ceil(count / columns));
	const columns = Array.from({ length: count }, (_, i) => i + 1).reduce((best, next) =>
		fits(next) > fits(best) + 1e-6 ? next : best
	);
	const rows = Math.ceil(count / columns);
	const needs = reach * (1 + SWELL) * CLEAR;
	const width = Math.min(fits(columns) / needs, Math.min(room.width, room.height) * LARGEST);
	const cell = width * needs;
	const places = sides.map((_, i): BigPlace => {
		const row = Math.floor(i / columns);
		const here = Math.min(columns, count - row * columns);
		return {
			x: room.width / 2 + ((i % columns) - (here - 1) / 2) * cell,
			y: room.height / 2 + (row - (rows - 1) / 2) * cell
		};
	});
	return { places, width, cell };
}

/**
 * Square to whoever looks, its number upright. A die of four has its numbers by its corners, so
 * it shows a flat side with the one rolled on top, where a corner held up would be hard to read.
 */
export function squareTurn(sides: DieSides, up: number): Turn {
	if (sides !== 4) return lyingTurn(sides, up);
	const { corners, flats } = solidOf(sides);
	const points = flats.find((flat) => flat.includes(up))!.map((at) => corners[at]);
	const middle = middleOf(points);
	const top = unit(plus(corners[up], middle, -1));
	return turnBetween(
		[unit(middle), top],
		[
			[0, 0, 1],
			[0, 1, 0]
		]
	);
}

/** A whole number of turns about this line, so that it ends as it began. */
const whole = (line: Vector, times: number, share: number): Turn => {
	const half = Math.PI * times * share;
	const [x, y, z] = unit(line);
	const sine = Math.sin(half);
	return [x * sine, y * sine, z * sine, Math.cos(half)];
};

/** How it is turned this far into its spin: quick at once, then ever slower. */
export function bigTurn(
	{ sides, from, to, seed }: { sides: DieSides; from: number; to: number; seed: number },
	share: number
): Turn {
	const s = Math.min(Math.max(share, 0), 1);
	const gone = 1 - (1 - s) ** 2;
	// It turns about one line all the way, as what spins freely does, and never back.
	const angle = chances(seed)() * 2 * Math.PI;
	const line: Vector = [Math.cos(angle), Math.sin(angle), 0.35];
	// It changes to the side picked while it is a blur.
	const change = Math.min(Math.max((s - 0.04) / 0.3, 0), 1);
	const face = between(squareTurn(sides, from), squareTurn(sides, to), change);
	return after(whole(line, SPINS, gone), face);
}
