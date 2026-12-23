/**
 * The lines of a shared drawing (A Fake Artist Goes to New York): each turn's one line, as it is
 * kept and sent.
 */

/**
 * One line on the drawing: who drew it, and its points as the scratch pad keeps them (flat x,
 * y, pressure triples in pad units, `core/scratch/scratch.ts`), drawn in the seat's own ink.
 */
export interface Stroke {
	seat: number;
	points: number[];
}

/** How far a point may sit from the drawing's corner, in pad units (a guard on what is kept). */
const MAX_EXTENT = 8;
/** How far a point may stand off the line without it when a line is thinned, in pad units. */
const THIN = 0.0015;
/** The most points a line keeps, so a scribble never fills the room it is sent to. */
const MAX_POINTS = 400;

/** How far point `i` of a line stands off the straight one between points `from` and `to`. */
function offLine(p: readonly number[], i: number, from: number, to: number): number {
	const [x, y] = [p[i * 3] - p[from * 3], p[i * 3 + 1] - p[from * 3 + 1]];
	const [dx, dy] = [p[to * 3] - p[from * 3], p[to * 3 + 1] - p[from * 3 + 1]];
	const length = Math.hypot(dx, dy);
	if (!length) return Math.hypot(x, y);
	const along = Math.min(1, Math.max(0, (x * dx + y * dy) / (length * length)));
	return Math.hypot(x - along * dx, y - along * dy);
}

/** The points a line keeps so none it drops stood further than `tolerance` off it. */
function thinned(p: readonly number[], tolerance: number): number[] {
	const last = p.length / 3 - 1;
	const keep = new Set([0, last]);
	const spans: [number, number][] = [[0, last]];
	for (let span = spans.pop(); span; span = spans.pop()) {
		const [from, to] = span;
		let far = -1;
		let most = tolerance;
		for (let i = from + 1; i < to; i++) {
			const off = offLine(p, i, from, to);
			if (off > most) [far, most] = [i, off];
		}
		if (far < 0) continue;
		keep.add(far);
		spans.push([from, far], [far, to]);
	}
	return [...keep].sort((a, b) => a - b).flatMap((i) => p.slice(i * 3, i * 3 + 3));
}

/**
 * A turn's line as it is kept and sent: whole triples, places and pressure in range, without
 * the points that don't bend it, so a line is a few hundred bytes and not many thousand.
 */
export function tidyLine(points: readonly number[]): number[] {
	const whole = points.length - (points.length % 3);
	const clean = points.slice(0, whole).map((p, i) => {
		const top = i % 3 === 2 ? 1 : MAX_EXTENT;
		const value = Math.min(top, Math.max(0, Number.isFinite(p) ? p : 0));
		return Math.round(value * 10_000) / 10_000;
	});
	if (clean.length <= 6) return clean;
	let tolerance = THIN;
	let line = thinned(clean, tolerance);
	while (line.length > MAX_POINTS * 3) line = thinned(clean, (tolerance *= 2));
	return line;
}

/** More numbers than a tidied line has; anything longer is not a line this app sent. */
const MAX_LINE = 6000;

/** Whether what a device sent is a line: whole triples of numbers. */
export const isLine = (v: unknown): v is number[] =>
	Array.isArray(v) &&
	v.length <= MAX_LINE &&
	v.length % 3 === 0 &&
	v.every((n) => Number.isFinite(n));
