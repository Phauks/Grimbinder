/** How far two dice are into each other, which no throw may show. */
import type { DieSides } from '../live-parts.ts';
import { cross, dot, plus, solidOf, turned, unit, type Turn, type Vector } from './solids.ts';

/** A die as it is at one moment: its solid, in size, place and turn. */
export interface PlacedDie {
	sides: DieSides;
	radius: number;
	place: Vector;
	turn: Turn;
}

interface Ways {
	outs: Vector[];
	edges: Vector[];
}
const known = new Map<DieSides, Ways>();
/** The directions its flat sides and its edges have, each once, whichever way it points. */
export function waysOf(sides: DieSides): Ways {
	const before = known.get(sides);
	if (before) return before;
	const { corners, flats } = solidOf(sides);
	const once = (all: Vector[]) =>
		all.filter((a, i) => all.findIndex((b) => Math.abs(dot(a, b)) > 1 - 1e-6) === i);
	const along = (from: number, to: number) => unit(plus(corners[to], corners[from], -1));
	const ways = {
		outs: once(flats.map((flat) => unit(cross(along(flat[0], flat[1]), along(flat[0], flat[2]))))),
		edges: once(
			flats.flatMap((flat) => flat.map((from, i) => along(from, flat[(i + 1) % flat.length])))
		)
	};
	known.set(sides, ways);
	return ways;
}

/** 0 when they are apart, else the least either would have to move. */
export function overlap(a: PlacedDie, b: PlacedDie): number {
	const between = plus(b.place, a.place, -1);
	if (Math.hypot(...between) >= a.radius + b.radius) return 0;
	const [cornersA, cornersB] = [a, b].map(({ sides, radius, turn }) =>
		solidOf(sides).corners.map((corner) => {
			const [x, y, z] = turned(corner, turn);
			return [x * radius, y * radius, z * radius] as const;
		})
	);
	const ways = [a, b].map(({ sides, turn }) => {
		const { outs, edges } = waysOf(sides);
		return {
			outs: outs.map((way) => turned(way, turn)),
			edges: edges.map((way) => turned(way, turn))
		};
	});
	let least = Infinity;
	/** True when there is room between them, looked at across this. */
	const apartAlong = (axis: Vector): boolean => {
		const apart = dot(between, axis);
		const way = apart < 0 ? -1 : 1;
		const reach = Math.max(...cornersA.map((corner) => dot(corner, axis) * way));
		const back = Math.max(...cornersB.map((corner) => -dot(corner, axis) * way));
		least = Math.min(least, reach + back - Math.abs(apart));
		return least <= 0;
	};
	if (ways[0].outs.some(apartAlong) || ways[1].outs.some(apartAlong)) return 0;
	for (const one of ways[0].edges)
		for (const other of ways[1].edges) {
			const axis = cross(one, other);
			if (Math.hypot(...axis) > 1e-3 && apartAlong(unit(axis))) return 0;
		}
	return least;
}
