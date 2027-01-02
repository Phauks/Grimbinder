/** A die's solid as three.js draws it: flat sides with worn edges between them, and where each side is on its picture. */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { DieSides } from '#lib/core/open-table/live-parts.ts';
import {
	cross,
	dot,
	middleOf,
	plus,
	solidOf,
	unit,
	type Vector
} from '#lib/core/open-table/dice-3d/solids.ts';

/** How much of a side's width its worn edge takes. */
const WORN: Record<DieSides, number> = {
	2: 0.07,
	4: 0.13,
	6: 0.13,
	8: 0.1,
	10: 0.1,
	12: 0.1,
	20: 0.1
};
/** What is round each side on the picture, so an edge never shows a bit of the next one. */
const ROOM = 1.14;

/** One side on the picture of them all, in squares. */
export interface Cell {
	/** The corners of the side there, from its middle, 1 being half a square. */
	outline: [number, number][];
	/** How far the nearest edge is from the middle, the same way. */
	inside: number;
	/** What is written there: a number, by its place, which way up and where its middle is. */
	marks: { side: number; x: number; y: number; round: number; size: number }[];
}

export interface DieSolid {
	geometry: BufferGeometry;
	cells: Cell[];
	columns: number;
	rows: number;
}

const same = (a: Vector, b: Vector) => dot(a, b) > 0.9999;

export function dieSolid(sides: DieSides): DieSolid {
	const { corners, flats, ups, tops } = solidOf(sides);
	// The rim of a coin has no side of its own: all of it shares one plain square.
	const faces = flats.map((flat) => {
		const points = flat.map((at) => corners[at]);
		const out = unit(cross(plus(points[1], points[0], -1), plus(points[2], points[0], -1)));
		const number = sides === 4 ? -1 : ups.findIndex((up) => same(up, out));
		return { flat, points, out, number, middle: middleOf(points) };
	});
	const numbered = faces.filter(({ number }) => number >= 0);
	const cellCount = sides === 4 ? 4 : sides === 2 ? 3 : numbered.length;
	const columns = Math.ceil(Math.sqrt(cellCount));
	const rows = Math.ceil(cellCount / columns);
	const cells: Cell[] = Array.from({ length: cellCount }, () => ({
		outline: [],
		inside: 1,
		marks: []
	}));

	const drawn = faces.map(({ flat, points, out, number, middle }, i) => {
		const cell = sides === 4 ? i : sides === 2 && number < 0 ? 2 : number;
		const top = number >= 0 ? tops[number] : unit(plus(points[0], middle, -1));
		const right = cross(top, out);
		const reach = Math.max(...points.map((p) => Math.hypot(...plus(p, middle, -1)))) * ROOM;
		const flatOf = (point: Vector): [number, number] => {
			const from = plus(point, middle, -1);
			return [dot(from, right) / reach, dot(from, top) / reach];
		};
		const uv = (point: Vector): [number, number] => {
			const [x, y] = flatOf(point);
			return [
				((cell % columns) + 0.5 + x / 2) / columns,
				1 - (Math.floor(cell / columns) + 0.5 - y / 2) / rows
			];
		};
		const edges = points.map((a, at) => {
			const b = points[(at + 1) % points.length];
			const along = unit(plus(b, a, -1));
			const from = plus(middle, a, -1);
			return Math.hypot(...plus(from, along, -dot(from, along)));
		});
		const inside = Math.min(...edges);
		const worn = WORN[sides] * (sides === 2 && number < 0 ? 0 : 1);
		const inner = points.map((point) => plus(middle, plus(point, middle, -1), 1 - worn));
		if (cell >= 0 && !(sides === 2 && number < 0)) {
			const marks =
				sides === 4
					? flat.map((side, at) => {
							const [x, y] = flatOf(points[at]);
							return { side, x: x * 0.44, y: y * 0.44, round: Math.atan2(-x, y), size: 0.8 };
						})
					: [{ side: number, x: 0, y: 0, round: 0, size: 1 }];
			cells[cell] = { outline: inner.map(flatOf), inside: inside / reach, marks };
		}
		return { flat, out, inner, uv };
	});

	const position: number[] = [];
	const normal: number[] = [];
	const uvs: number[] = [];
	type Point = { at: Vector; out: Vector; uv: [number, number] };
	const put = (points: Point[]) => {
		// Anticlockwise from outside, whichever way they came.
		const middle = middleOf(points.map(({ at }) => at));
		const [a, b, c] = points.map(({ at }) => at);
		const turn = dot(cross(plus(b, a, -1), plus(c, a, -1)), middle) < 0;
		const inOrder = turn ? points.toReversed() : points;
		for (let i = 1; i < inOrder.length - 1; i++)
			for (const point of [inOrder[0], inOrder[i], inOrder[i + 1]]) {
				position.push(...point.at);
				normal.push(...point.out);
				uvs.push(...point.uv);
			}
	};
	for (const { inner, out, uv } of drawn) put(inner.map((at) => ({ at, out, uv: uv(at) })));
	// Between two sides, lit as if it were round.
	drawn.forEach((a, i) =>
		a.flat.forEach((corner, at) => {
			const next = a.flat[(at + 1) % a.flat.length];
			const j = drawn.findIndex(
				(b, k) => k > i && b.flat.includes(corner) && b.flat.includes(next)
			);
			if (j < 0) return;
			const b = drawn[j];
			const point = (of: typeof a, which: number): Point => {
				const place = of.inner[of.flat.indexOf(which)];
				return { at: place, out: of.out, uv: a.uv(place) };
			};
			put([point(a, corner), point(a, next), point(b, next), point(b, corner)]);
		})
	);
	corners.forEach((corner, at) => {
		const round = drawn.filter(({ flat }) => flat.includes(at));
		const axis = unit(corner);
		const across = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
		const up = cross(axis, across);
		const points = round
			.map(({ inner, flat, out }) => ({ at: inner[flat.indexOf(at)], out }))
			.toSorted(
				(a, b) =>
					Math.atan2(dot(a.at, up), dot(a.at, across)) -
					Math.atan2(dot(b.at, up), dot(b.at, across))
			);
		put(points.map((point) => ({ ...point, uv: round[0].uv(point.at) })));
	});

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
	geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
	geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
	return { geometry, cells, columns, rows };
}
