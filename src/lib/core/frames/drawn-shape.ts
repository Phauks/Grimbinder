/**
 * Where a shape of someone's own comes from (plan M245): the outlines in an SVG file, or strokes
 * drawn on the screen, as one path on the grid (path.ts).
 */
import { fitPath, MAX_SEGMENTS, parsePath, type Path, type Segment } from './path.ts';

/** An SVG transform: a, b, c, d, e, f. */
export type Matrix = readonly [number, number, number, number, number, number];
export interface Outline {
	d: string;
	matrix?: Matrix;
}
export type Point = readonly [x: number, y: number];

const moved = (path: Path, [a, b, c, d, e, f]: Matrix): Path =>
	path.map(({ cmd, at }) => ({
		cmd,
		at: at.map((n, i) => (i % 2 ? b * at[i - 1] + d * n + f : a * n + c * at[i + 1] + e))
	}));

/** Every outline of a file as one shape; undefined when one can't be read or they are too many. */
export function shapeOfOutlines(outlines: readonly Outline[]): Path | undefined {
	const all: Segment[] = [];
	for (const { d, matrix } of outlines) {
		const path = parsePath(d);
		if (!path) return undefined;
		all.push(...(matrix ? moved(path, matrix) : path));
		if (all.length > MAX_SEGMENTS) return undefined;
	}
	return all.length ? fitPath(all) : undefined;
}

/** How far a point is from the line between two others. */
function off([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
	const [dx, dy] = [bx - ax, by - ay];
	const long = Math.hypot(dx, dy);
	return long ? Math.abs(dy * (x - ax) - dx * (y - ay)) / long : Math.hypot(x - ax, y - ay);
}

/** A stroke without the points that hardly change it (Ramer, Douglas and Peucker's way). */
function plainer(points: readonly Point[], most: number): Point[] {
	if (points.length < 3) return [...points];
	const [first, last] = [points[0], points[points.length - 1]];
	let far = 0;
	let at = 0;
	for (let i = 1; i < points.length - 1; i++) {
		const d = off(points[i], first, last);
		if (d > far) [far, at] = [d, i];
	}
	if (far <= most) return [first, last];
	return [
		...plainer(points.slice(0, at + 1), most).slice(0, -1),
		...plainer(points.slice(at), most)
	];
}

/** Whether the outline turns sharply at `b`, which then stays a corner. */
function corner([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point): boolean {
	const turn = Math.atan2(cy - by, cx - bx) - Math.atan2(by - ay, bx - ax);
	return Math.cos(turn) < 0.7;
}

/** One stroke as a closed outline: a smooth line through its points, but for its corners. */
function outlineOf(stroke: readonly Point[], most: number): Segment[] {
	// From its first point out to its farthest and back, so a loop isn't read as one point.
	const [sx, sy] = stroke[0];
	const away = stroke.map(([x, y]) => Math.hypot(x - sx, y - sy));
	const far = away.indexOf(Math.max(...away));
	const points = [
		...plainer(stroke.slice(0, far + 1), most).slice(0, -1),
		...plainer(stroke.slice(far), most)
	];
	const [ex, ey] = points[points.length - 1];
	if (points.length > 3 && Math.hypot(ex - sx, ey - sy) < most * 4) points.pop();
	const n = points.length;
	if (n < 3) return [];
	const at = (i: number) => points[(i + n) % n];
	/** Which way the line goes at a point, as it goes from one neighbour to the other. */
	const way = (i: number): Point => {
		const [[ax, ay], [bx, by]] = [at(i - 1), at(i + 1)];
		const long = Math.hypot(bx - ax, by - ay);
		return !long || corner(at(i - 1), at(i), at(i + 1))
			? [0, 0]
			: [(bx - ax) / long, (by - ay) / long];
	};
	const segments: Segment[] = [{ cmd: 'M', at: [...points[0]] }];
	for (let i = 0; i < n; i++) {
		const [[x0, y0], [x1, y1]] = [at(i), at(i + 1)];
		const [[px, py], [qx, qy]] = [way(i), way(i + 1)];
		// A third of this stretch, so a long one beside it can't throw the line past its end.
		const pull = Math.hypot(x1 - x0, y1 - y0) / 3;
		segments.push({
			cmd: 'C',
			at: [x0 + px * pull, y0 + py * pull, x1 - qx * pull, y1 - qy * pull, x1, y1]
		});
	}
	return [...segments, { cmd: 'Z', at: [] }];
}

/**
 * Strokes as one shape, each closed and filled, drawn in a box `side` across. `both` adds each
 * one's mirror image, left for right, so a drawing by hand comes out even.
 */
export function shapeOfStrokes(
	strokes: readonly (readonly Point[])[],
	side: number,
	both = false
): Path | undefined {
	const all = both ? strokes.flatMap((s) => [s, s.map(([x, y]): Point => [side - x, y])]) : strokes;
	const path = all.flatMap((stroke) => (stroke.length > 2 ? outlineOf(stroke, side / 160) : []));
	return path.length && path.length <= MAX_SEGMENTS ? fitPath(path) : undefined;
}
