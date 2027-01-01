/**
 * Shapes people draw for their laurels (plan M245, Trevor 2027-01-01: "Layers and your own
 * shapes"), as the outline SVG writes: any path is read into plain moves, lines and curves, and
 * only those are ever written out again, so a shared shape is numbers and never markup. Kept on
 * a grid of `GRID` steps a side, one character a number, a shape is short enough to travel in a
 * frame's id, as the rest of a laurel does.
 */

/** A move, a line, a curve (two controls, then its end) or a close, in absolute numbers. */
export interface Segment {
	cmd: 'M' | 'L' | 'C' | 'Z';
	at: readonly number[];
}
export type Path = readonly Segment[];

/** The most of a path's text that is read, and the most moves, lines and curves kept of it. */
export const MAX_PATH_TEXT = 20_000;
export const MAX_SEGMENTS = 400;

const ARGS: Readonly<Record<string, number>> = {
	M: 2,
	L: 2,
	H: 1,
	V: 1,
	C: 6,
	S: 4,
	Q: 4,
	T: 2,
	A: 7,
	Z: 0
};
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
const FLAG = /[01]/y;
const GAP = /[\s,]*/y;

/** An SVG path's commands with their numbers, a repeated one written out; undefined when it's none. */
function commands(text: string): { cmd: string; args: number[] }[] | undefined {
	const found: { cmd: string; args: number[] }[] = [];
	let i = 0;
	const take = (what: RegExp): string | undefined => {
		what.lastIndex = i;
		const match = what.exec(text)?.[0];
		if (match !== undefined) i += match.length;
		return match;
	};
	take(GAP);
	let cmd = '';
	while (i < text.length) {
		const letter = text[i];
		if (Object.hasOwn(ARGS, letter.toUpperCase())) {
			cmd = letter;
			i++;
		} else if (!cmd || cmd.toUpperCase() === 'Z') return undefined;
		else if (cmd === 'M') cmd = 'L';
		else if (cmd === 'm') cmd = 'l';
		const args: number[] = [];
		for (let n = 0; n < ARGS[cmd.toUpperCase()]; n++) {
			take(GAP);
			// An arc's two flags may be written with nothing between them and the next number.
			const flag = cmd.toUpperCase() === 'A' && (n === 3 || n === 4);
			const number = Number(take(flag ? FLAG : NUMBER) ?? Number.NaN);
			if (!Number.isFinite(number)) return undefined;
			args.push(number);
		}
		if (!found.length && cmd.toUpperCase() !== 'M') return undefined;
		found.push({ cmd, args });
		if (found.length > MAX_SEGMENTS * 2) return undefined;
		take(GAP);
	}
	return found;
}

/** An arc as curves, a quarter turn each at most (the SVG specification's own formulas, F.6). */
function arcCurves(from: readonly [number, number], arc: readonly number[]): number[][] {
	const [x0, y0] = from;
	const [rawX, rawY, tilt, large, sweep, x, y] = arc;
	let [rx, ry] = [Math.abs(rawX), Math.abs(rawY)];
	if (x0 === x && y0 === y) return [];
	if (!rx || !ry) return [[x0, y0, x, y, x, y]];
	const [cos, sin] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
	const [dx, dy] = [(x0 - x) / 2, (y0 - y) / 2];
	const [px, py] = [cos * dx + sin * dy, cos * dy - sin * dx];
	const grow = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2);
	if (grow > 1) [rx, ry] = [rx * grow, ry * grow];
	const part = (rx * py) ** 2 + (ry * px) ** 2;
	const k =
		(large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - part) / (part || 1)));
	const [mx, my] = [(k * rx * py) / ry, (-k * ry * px) / rx];
	const [cx, cy] = [cos * mx - sin * my + (x0 + x) / 2, sin * mx + cos * my + (y0 + y) / 2];
	const start = Math.atan2((py - my) / ry, (px - mx) / rx);
	let turn = Math.atan2((-py - my) / ry, (-px - mx) / rx) - start;
	if (sweep && turn < 0) turn += 2 * Math.PI;
	if (!sweep && turn > 0) turn -= 2 * Math.PI;
	const parts = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9));
	const step = turn / parts;
	const pull = (4 / 3) * Math.tan(step / 4);
	const on = (a: number, along: number): [number, number] => {
		const [ux, uy] = [
			rx * (Math.cos(a) - along * Math.sin(a)),
			ry * (Math.sin(a) + along * Math.cos(a))
		];
		return [cx + cos * ux - sin * uy, cy + sin * ux + cos * uy];
	};
	return Array.from({ length: parts }, (_, i) => {
		const [a, b] = [start + i * step, start + (i + 1) * step];
		const end: [number, number] = i === parts - 1 ? [x, y] : on(b, 0);
		return [...on(a, pull), ...on(b, -pull), ...end];
	});
}

/** An SVG path's text as moves, lines and curves; undefined when it isn't one or is too long. */
export function parsePath(text: string): Path | undefined {
	if (text.length > MAX_PATH_TEXT) return undefined;
	const list = commands(text);
	if (!list?.length) return undefined;
	const out: Segment[] = [];
	let [x, y, startX, startY] = [0, 0, 0, 0];
	/** The last curve's second control, which S and T mirror. */
	let control: { cmd: 'C' | 'Q'; x: number; y: number } | undefined;
	for (const { cmd, args } of list) {
		const kind = cmd.toUpperCase();
		const relative = cmd !== kind;
		const a = args.map((n, i) => {
			if (!relative) return n;
			if (kind === 'H') return n + x;
			if (kind === 'V') return n + y;
			if (kind === 'A') return i === 5 ? n + x : i === 6 ? n + y : n;
			return n + (i % 2 ? y : x);
		});
		const mirrored = (of: 'C' | 'Q'): [number, number] =>
			control?.cmd === of ? [2 * x - control.x, 2 * y - control.y] : [x, y];
		const curve = (at: number[]) => out.push({ cmd: 'C', at });
		/** A curve with one control, as one with two. */
		const bend = (qx: number, qy: number, ex: number, ey: number) => {
			curve([
				x + (2 / 3) * (qx - x),
				y + (2 / 3) * (qy - y),
				ex + (2 / 3) * (qx - ex),
				ey + (2 / 3) * (qy - ey),
				ex,
				ey
			]);
			control = { cmd: 'Q', x: qx, y: qy };
		};
		const before = control;
		if (kind === 'Z') {
			out.push({ cmd: 'Z', at: [] });
			[x, y] = [startX, startY];
			control = undefined;
			continue;
		}
		let end: [number, number] = [a[a.length - 2], a[a.length - 1]];
		if (kind === 'M') {
			out.push({ cmd: 'M', at: end });
			[startX, startY] = end;
		} else if (kind === 'L') out.push({ cmd: 'L', at: end });
		else if (kind === 'H' || kind === 'V') {
			end = kind === 'H' ? [a[0], y] : [x, a[0]];
			out.push({ cmd: 'L', at: end });
		} else if (kind === 'C') {
			curve(a);
			control = { cmd: 'C', x: a[2], y: a[3] };
		} else if (kind === 'S') {
			curve([...mirrored('C'), ...a]);
			control = { cmd: 'C', x: a[0], y: a[1] };
		} else if (kind === 'Q') bend(a[0], a[1], a[2], a[3]);
		else if (kind === 'T') bend(...mirrored('Q'), a[0], a[1]);
		else for (const at of arcCurves([x, y], a)) curve(at);
		if (control === before) control = undefined;
		[x, y] = end;
		if (out.length > MAX_SEGMENTS) return undefined;
	}
	return out.length > 1 ? out : undefined;
}

/** The steps a side of the grid a shape is kept on: the values one character of a code can have. */
export const GRID = 84;
/** Base 85's own characters, but for its `-`, which a frame's id uses itself. */
const DIGITS =
	'0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.,:+=^!/*?&<>()[]{}@%$#';

/**
 * A path on the grid: as large as fits, in the middle, keeping its proportions. One already there
 * stays as it is. Undefined when it has no size.
 */
export function fitPath(path: Path): Path | undefined {
	const xs = path.flatMap(({ at }) => at.filter((_, i) => i % 2 === 0));
	const ys = path.flatMap(({ at }) => at.filter((_, i) => i % 2 === 1));
	const [left, top] = [Math.min(...xs), Math.min(...ys)];
	const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
	const scale = GRID / Math.max(width, height);
	if (!Number.isFinite(scale)) return undefined;
	const place = (size: number) => Math.floor((GRID - Math.round(size * scale)) / 2);
	const [right, down] = [place(width), place(height)];
	return path.map(({ cmd, at }) => ({
		cmd,
		at: at.map((n, i) =>
			i % 2 ? Math.round((n - top) * scale) + down : Math.round((n - left) * scale) + right
		)
	}));
}

/** A path on the grid as its code: each run of one command, how long it is, then its numbers. */
export function encodePath(path: Path): string {
	let code = '';
	for (let i = 0; i < path.length;) {
		const { cmd } = path[i];
		let run = 1;
		while (run < GRID && path[i + run]?.cmd === cmd) run++;
		code += cmd + DIGITS[run];
		for (const { at } of path.slice(i, i + run)) code += at.map((n) => DIGITS[n]).join('');
		i += run;
	}
	return code;
}

const NUMBERS_OF = { M: 2, L: 2, C: 6, Z: 0 } as const;

/** The path a code names; undefined for anything `encodePath` didn't write. */
export function decodePath(code: string): Path | undefined {
	const path: Segment[] = [];
	for (let i = 0; i < code.length;) {
		const cmd = code[i] as Segment['cmd'];
		if (!Object.hasOwn(NUMBERS_OF, cmd)) return undefined;
		const run = DIGITS.indexOf(code[i + 1] ?? '-');
		const each = NUMBERS_OF[cmd];
		i += 2;
		if (run < 1 || path.length + run > MAX_SEGMENTS) return undefined;
		for (let n = 0; n < run; n++, i += each) {
			const at = [...code.slice(i, i + each)].map((digit) => DIGITS.indexOf(digit));
			if (at.length < each || at.includes(-1)) return undefined;
			path.push({ cmd, at });
		}
	}
	if (path[0]?.cmd !== 'M' || path.length < 2) return undefined;
	return encodePath(path) === code ? path : undefined;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Where a shape goes: its size against its own, its turn in degrees, and its middle. */
export interface Place {
	x: number;
	y: number;
	scale: number;
	turn: number;
	flip?: boolean;
}

/** A path drawn about `middle` (its own centre, both ways) and put in its place, as SVG text. */
export function placePath(path: Path, middle: number, { x, y, scale, turn, flip }: Place): string {
	const radians = (turn * Math.PI) / 180;
	const [cos, sin] = [Math.cos(radians) * scale, Math.sin(radians) * scale];
	let d = '';
	for (const { cmd, at } of path) {
		d += cmd;
		for (let i = 0; i < at.length; i += 2) {
			const across = (at[i] - middle) * (flip ? -1 : 1);
			const down = at[i + 1] - middle;
			const point = `${round(x + across * cos - down * sin)} ${round(y + across * sin + down * cos)}`;
			d += i ? ` ${point}` : point;
		}
	}
	return d;
}

/** A path as SVG text, in its own numbers. */
export const pathText = (path: Path): string =>
	placePath(path, 0, { x: 0, y: 0, scale: 1, turn: 0 });
