/**
 * The dice as solids: their corners, their flat sides, which number is on which, and every way a
 * die can be turned and still fill the same space. A throw (throw.ts) is worked out for the solid
 * alone, so the die may be turned any of those ways before it, and lands on the side the room
 * chose with nothing to put right at the end.
 */
import type { DieSides } from '../live-parts.ts';

export type Vector = readonly [number, number, number];
/** x, y, z and w. */
export type Turn = readonly [number, number, number, number];

export interface Solid {
	/** About its middle, the furthest at 1. */
	corners: readonly Vector[];
	/** The corners of each flat side, anticlockwise from outside. */
	flats: readonly (readonly number[])[];
	/** Which way each number faces when it is the one that is up, from 0. */
	ups: readonly Vector[];
	/** Which way the top of each number points on it. */
	tops: readonly Vector[];
	/** Every turn that leaves the solid as it was. */
	turns: readonly Turn[];
}

export const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vector, b: Vector): Vector => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const plus = (a: Vector, b: Vector, times = 1): Vector => [
	a[0] + b[0] * times,
	a[1] + b[1] * times,
	a[2] + b[2] * times
];
export const scaled = (a: Vector, by: number): Vector => [a[0] * by, a[1] * by, a[2] * by];
export const unit = (a: Vector): Vector => scaled(a, 1 / Math.hypot(...a));
export const middleOf = (points: readonly Vector[]): Vector =>
	scaled(
		points.reduce<Vector>((sum, point) => plus(sum, point), [0, 0, 0]),
		1 / points.length
	);

/** This turn after that one. */
export const after = ([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn => [
	aw * bx + ax * bw + ay * bz - az * by,
	aw * by - ax * bz + ay * bw + az * bx,
	aw * bz + ax * by - ay * bx + az * bw,
	aw * bw - ax * bx - ay * by - az * bz
];
export function turned(point: Vector, [x, y, z, w]: Turn): Vector {
	const axis: Vector = [x, y, z];
	const twice = scaled(cross(axis, point), 2);
	return plus(plus(point, twice, w), cross(axis, twice));
}
/** From one turn to another by this share, the short way and evenly. */
export function between(from: Turn, to: Turn, share: number): Turn {
	const same = from.reduce((sum, part, i) => sum + part * to[i], 0);
	const angle = Math.acos(Math.min(Math.abs(same), 1));
	const [a, b] =
		angle < 1e-4
			? [1 - share, share]
			: [
					Math.sin((1 - share) * angle) / Math.sin(angle),
					Math.sin(share * angle) / Math.sin(angle)
				];
	const way = same < 0 ? -b : b;
	const [x, y, z, w] = from.map((part, i) => part * a + to[i] * way);
	return [x, y, z, w];
}
/** A turn about the line straight up from the table. */
export const about = (angle: number): Turn => [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)];

/** The turn that takes one pair of directions at right angles to another. */
export function turnBetween([a, b]: [Vector, Vector], [c, d]: [Vector, Vector]): Turn {
	const from = [a, b, cross(a, b)];
	const to = [c, d, cross(c, d)];
	const m = (row: number, column: number) =>
		to.reduce((sum, axis, i) => sum + axis[row] * from[i][column], 0);
	const [xx, yy, zz] = [m(0, 0), m(1, 1), m(2, 2)];
	// The largest part is worked out first, so nothing is divided by almost nothing.
	const parts: Turn[] = [
		[1 + xx - yy - zz, m(0, 1) + m(1, 0), m(0, 2) + m(2, 0), m(2, 1) - m(1, 2)],
		[m(0, 1) + m(1, 0), 1 - xx + yy - zz, m(1, 2) + m(2, 1), m(0, 2) - m(2, 0)],
		[m(0, 2) + m(2, 0), m(1, 2) + m(2, 1), 1 - xx - yy + zz, m(1, 0) - m(0, 1)],
		[m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1), 1 + xx + yy + zz]
	];
	const best = parts.reduce((most, part, i) => (part[i] > most[parts.indexOf(most)] ? part : most));
	const size = Math.hypot(...best);
	return [best[0] / size, best[1] / size, best[2] / size, best[3] / size];
}

const NEAR = 1e-6;
const same = (a: Vector, b: Vector) => Math.hypot(...plus(a, b, -1)) < 1e-4;

/** The flat sides of the solid with these corners. */
function flatsOf(corners: readonly Vector[]): number[][] {
	const found: { out: Vector; on: number[] }[] = [];
	corners.forEach((a, i) =>
		corners.forEach((b, j) =>
			corners.forEach((c, k) => {
				if (i >= j || i >= k || j === k) return;
				const normal = cross(plus(b, a, -1), plus(c, a, -1));
				if (Math.hypot(...normal) < NEAR) return;
				const out = unit(normal);
				const far = dot(out, a);
				if (corners.some((corner) => dot(out, corner) > far + 1e-4)) return;
				if (found.some((flat) => same(flat.out, out))) return;
				const on = corners.flatMap((corner, at) => (dot(out, corner) > far - 1e-4 ? [at] : []));
				found.push({ out, on });
			})
		)
	);
	return found.map(({ out, on }) => {
		const middle = middleOf(on.map((at) => corners[at]));
		const across = unit(plus(corners[on[0]], middle, -1));
		const up = cross(out, across);
		const angle = (at: number) => {
			const from = plus(corners[at], middle, -1);
			return Math.atan2(dot(from, up), dot(from, across));
		};
		return on.toSorted((a, b) => angle(a) - angle(b));
	});
}

const outOf = (corners: readonly Vector[], flat: readonly number[]): Vector =>
	unit(
		cross(
			plus(corners[flat[1]], corners[flat[0]], -1),
			plus(corners[flat[2]], corners[flat[0]], -1)
		)
	);

const signs = [1, -1];
const GOLD = (1 + Math.sqrt(5)) / 2;
const round = (x: number, y: number, z: number): Vector[] => [
	[x, y, z],
	[y, z, x],
	[z, x, y]
];
const box = signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vector => [x, y, z])));

/** How thick a coin is for its width, and how many corners stand for its rim. */
const COIN = { half: 0.09, corners: 20 };

function cornersOf(sides: DieSides): Vector[] {
	switch (sides) {
		case 2:
			return Array.from({ length: COIN.corners }, (_, i) => {
				const angle = (i / COIN.corners) * 2 * Math.PI;
				return signs.map((z): Vector => [Math.cos(angle), Math.sin(angle), z * COIN.half]);
			}).flat();
		case 4:
			return box.filter(([x, y, z]) => x * y * z > 0);
		case 6:
			return box;
		case 8:
			return signs.flatMap((s) => round(s, 0, 0));
		case 10: {
			// Ten kites: two points, and a belt of ten corners up and down by what keeps them flat.
			const dip = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5));
			const belt = Array.from({ length: 10 }, (_, i): Vector => {
				const angle = (i / 10) * 2 * Math.PI;
				return [Math.cos(angle), Math.sin(angle), i % 2 ? dip : -dip];
			});
			return [[0, 0, 1], [0, 0, -1], ...belt];
		}
		case 12:
			return [...box, ...signs.flatMap((a) => signs.flatMap((b) => round(0, a / GOLD, b * GOLD)))];
		case 20:
			return signs.flatMap((a) => signs.flatMap((b) => round(0, a, b * GOLD)));
	}
}

/**
 * Which flat has each number. Numbers on opposite sides add up to one more than there are, as on
 * real dice, and each next number is as far as it can be from the one before.
 */
function numbered(outs: readonly Vector[]): number[] {
	const order: number[] = Array(outs.length).fill(-1);
	const left = new Set(outs.keys());
	let last: Vector = outs[0];
	for (let low = 0; low < outs.length / 2; low++) {
		const at = [...left].reduce((best, i) => {
			const near = dot(outs[i], last) - dot(outs[best], last);
			return near < -1e-6 ? i : best;
		});
		const other = outs.findIndex((out) => dot(out, outs[at]) < -1 + 1e-4);
		[order[low], order[outs.length - 1 - low]] = [at, other];
		left.delete(at);
		left.delete(other);
		// From a side next to it, so that the numbers go round the die.
		last = plus(scaled(outs[at], 0.4), last, 0.6);
	}
	return order;
}

function made(sides: DieSides): Solid {
	const raw = cornersOf(sides);
	const size = Math.max(...raw.map((corner) => Math.hypot(...corner)));
	const corners = raw.map((corner) => scaled(corner, 1 / size));
	let flats = flatsOf(corners);
	const outs = flats.map((flat) => outOf(corners, flat));
	let ups: Vector[];
	if (sides === 4) ups = corners.map(unit);
	else if (sides === 2)
		ups = [
			[0, 0, 1],
			[0, 0, -1]
		];
	else {
		const order = numbered(outs);
		flats = order.map((at) => flats[at]);
		ups = order.map((at) => outs[at]);
	}
	/** Towards a corner, or a side of the square on a die of six. */
	const tops = ups.map((up, i): Vector => {
		if (sides === 2) return [0, 1, 0];
		const flat = sides === 4 ? [(i + 1) % 4] : flats[i];
		const points = flat.map((at) => corners[at]);
		const middle = sides === 4 ? scaled(up, dot(points[0], up)) : middleOf(points);
		const far = points.reduce((a, b) =>
			Math.hypot(...plus(b, middle, -1)) > Math.hypot(...plus(a, middle, -1)) + 1e-4 ? b : a
		);
		const aim = sides === 6 ? plus(points[0], points[1]) : far;
		const level = plus(plus(aim, middle, sides === 6 ? -2 : -1), up, 0);
		return unit(plus(level, up, -dot(level, up)));
	});
	const turns: Turn[] = [];
	// Every way to lay one number with its top towards a corner over another, if all corners match.
	const spin = sides === 2 ? 2 : 60;
	ups.forEach((up, i) => {
		for (let step = 0; step < spin; step++) {
			const angle = (step / spin) * 2 * Math.PI;
			const top = plus(scaled(tops[i], Math.cos(angle)), cross(up, tops[i]), Math.sin(angle));
			const turn = turnBetween([ups[0], tops[0]], [up, top]);
			const fits = corners.every((corner) => {
				const to = turned(corner, turn);
				return corners.some((other) => same(other, to));
			});
			if (fits) turns.push(turn);
		}
	});
	return { corners, flats, ups, tops, turns };
}

const solids = new Map<DieSides, Solid>();
export function solidOf(sides: DieSides): Solid {
	const solid = solids.get(sides) ?? made(sides);
	solids.set(sides, solid);
	return solid;
}

/** The number that is up when it is turned like this, and how level it lies: 1 is flat. */
export function upAt(sides: DieSides, turn: Turn): { up: number; level: number } {
	const levels = solidOf(sides).ups.map((up) => turned(up, turn)[2]);
	const level = Math.max(...levels);
	return { up: levels.indexOf(level), level };
}

/** The turn that lays it with this number up, and its top this far round from away from us. */
export const lyingTurn = (sides: DieSides, up: number, round = 0): Turn => {
	const { ups, tops } = solidOf(sides);
	const laid = turnBetween(
		[ups[up], tops[up]],
		[
			[0, 0, 1],
			[0, 1, 0]
		]
	);
	return after(about(round), laid);
};

/** How far its middle is above the table when it lies on a side. */
export const restingHeight = (sides: DieSides): number => {
	const turn = lyingTurn(sides, 0);
	return -Math.min(...solidOf(sides).corners.map((corner) => turned(corner, turn)[2]));
};

const hefts = new Map<DieSides, Vector>();
/** How hard it is to turn about each of its own lines, for a weight and a radius of 1. */
export function heftOf(sides: DieSides): Vector {
	const known = hefts.get(sides);
	if (known) return known;
	const { corners, flats } = solidOf(sides);
	let all = 0;
	const squares = [0, 0, 0];
	// Cut into pieces from its middle to each triangle of its sides.
	for (const flat of flats)
		for (let i = 2; i < flat.length; i++) {
			const [a, b, c] = [flat[0], flat[i - 1], flat[i]].map((at) => corners[at]);
			const room = dot(a, cross(b, c)) / 6;
			all += room;
			for (const at of [0, 1, 2]) {
				const [p, q, r] = [a[at], b[at], c[at]];
				squares[at] += (room * (p * p + q * q + r * r + p * q + q * r + r * p)) / 10;
			}
		}
	const [x, y, z] = squares.map((square) => square / all);
	const heft: Vector = [y + z, x + z, x + y];
	hefts.set(sides, heft);
	return heft;
}
