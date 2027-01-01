/**
 * The Workshop laurel file (Trevor, 2026-12-18: "Laurels should be moved to workshop"): the
 * settings of one wreath for the app's own laurel drawing (laurel.ts), as plain JSON anyone can
 * write by hand:
 *
 *     { "kind": "laurel", "format": 1, "id": "olive", "name": "Olive",
 *       "wreath": { "nodes": 15, "length": 10.5, "width": 0.19, "outerAngle": 20,
 *                   "pattern": "pairs", "shape": "laurel" } }
 *
 * or, in format 2, layers drawn one over another and the shapes its maker drew (plan M245,
 * laurel-layers.ts):
 *
 *     { "kind": "laurel", "format": 2, "id": "crowned", "name": "Crowned",
 *       "layers": [{ "kind": "band" }, { "kind": "piece", "shape": "crown" }] }
 *
 * Each setting is read field by field within its limits, and the wreath must draw inside the
 * token and clear of the face, so a laurel is only ever data for the app's own drawing (shared
 * files are data, never code). A player's frame names the laurel by its settings
 * (`laurelCode`), so a laurel shows at the table on devices that never downloaded it.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { isKindOfFile, readFileHead, type FileHead, type HeadProblem } from './file-head.ts';
import {
	drawWreath,
	LAUREL_COLOURS,
	LAUREL_FACE_RADIUS,
	WREATH_LEAVES,
	WREATH_PATTERNS,
	type Wreath,
	type WreathFruit
} from './laurel.ts';
import {
	laurelLayersFile,
	layersCode,
	readLaurelLayers,
	type LaurelDrawing,
	type LaurelLayersProblem
} from './laurel-layers.ts';

export const LAUREL_KIND = 'laurel';
/** One wreath; files people have shared in it read in every later build. */
export const WREATH_FORMAT = 1;
/** Layers. A file in any other format doesn't load. */
export const LAUREL_FORMAT = 2;

/** A laurel as the Library keeps it: one wreath, or layers. */
export type LaurelFile = FileHead & ({ wreath: Wreath } | LaurelDrawing);

export type LaurelProblem =
	'not-laurel' | HeadProblem | 'bad-wreath' | 'outside' | LaurelLayersProblem;

export type LaurelRead =
	{ ok: true; laurel: LaurelFile } | { ok: false; problem: LaurelProblem; where?: string };

/** Each number a wreath has, in the order its code lists them, with its limits. */
const NUMBERS = [
	['nodes', 4, 40, true],
	['length', 2, 20, false],
	['width', 0.1, 1, false],
	['outerAngle', 0, 80, false],
	['innerAngle', 0, 80, false],
	['innerScale', 0.3, 1.5, false],
	['stemRadius', 36, 47, false],
	['stemWidth', 0, 4, false],
	['ink', 0, 3, false],
	['wave', 0, 3, false],
	['jitter', 0, 30, false]
] as const satisfies readonly (readonly [keyof Wreath, number, number, boolean])[];
type NumberKey = (typeof NUMBERS)[number][0];
/** The same limits by setting, for the file guide. */
export const WREATH_LIMITS = Object.fromEntries(
	NUMBERS.map(([key, min, max]) => [key, { min, max }])
) as Readonly<Record<NumberKey, { min: number; max: number }>>;
const REQUIRED: readonly NumberKey[] = ['nodes', 'length', 'width', 'outerAngle'];
const FRUIT = [
	['every', 1, 10, true],
	['radius', 0.5, 3, false],
	['out', 0, 6, false]
] as const;

function inRange(raw: unknown, min: number, max: number, whole: boolean): number | undefined {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
	if (raw < min || raw > max || (whole && !Number.isInteger(raw))) return undefined;
	// Two decimals at most, so a wreath's code stays short.
	return Math.round(raw * 100) / 100;
}

function readFruit(raw: unknown): WreathFruit | undefined {
	if (!isObject(raw)) return undefined;
	const fruit: Partial<WreathFruit> = {};
	for (const [key, min, max, whole] of FRUIT) {
		const n = inRange(raw[key], min, max, whole);
		if (n === undefined) return undefined;
		fruit[key] = n;
	}
	if (raw.paint !== 'base' && raw.paint !== 'dark') return undefined;
	return { ...(fruit as Omit<WreathFruit, 'paint'>), paint: raw.paint };
}

/** Every number in a path, as [x, y] pairs. */
function points(d: string): [number, number][] {
	const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
	return Array.from({ length: Math.floor(n.length / 2) }, (_, i) => [n[2 * i], n[2 * i + 1]]);
}

/** Whether the wreath draws inside the token, with no leaf reaching into the face's middle. */
export function wreathFits(wreath: Wreath): boolean {
	return drawWreath(wreath, LAUREL_COLOURS.gold).every(
		(shape) =>
			shape.shape !== 'path' ||
			points(shape.d).every(
				([x, y]) =>
					x >= 0 &&
					x <= 100 &&
					y >= 0 &&
					y <= 100 &&
					Math.hypot(x - 50, y - 50) > LAUREL_FACE_RADIUS - 6
			)
	);
}

/** A wreath's settings, each within its limits; undefined when any is missing or wrong. */
export function readWreath(raw: unknown): Wreath | undefined {
	if (!isObject(raw)) return undefined;
	const shape = WREATH_LEAVES.find((leaf) => leaf === raw.shape);
	const pattern = WREATH_PATTERNS.find((p) => p === raw.pattern);
	if (!shape || !pattern) return undefined;
	const numbers: Partial<Record<NumberKey, number>> = {};
	for (const [key, min, max, whole] of NUMBERS) {
		if (raw[key] === undefined && !REQUIRED.includes(key)) continue;
		const n = inRange(raw[key], min, max, whole);
		if (n === undefined) return undefined;
		numbers[key] = n;
	}
	if (raw.thorns !== undefined && typeof raw.thorns !== 'boolean') return undefined;
	const fruit = raw.fruit === undefined ? undefined : readFruit(raw.fruit);
	if (raw.fruit !== undefined && !fruit) return undefined;
	return {
		...(numbers as Pick<Wreath, NumberKey> & Pick<Wreath, 'nodes' | 'length'>),
		shape,
		pattern,
		...(raw.thorns ? { thorns: true } : {}),
		...(fruit ? { fruit } : {})
	} as Wreath;
}

/**
 * A wreath as one short code, for a frame id: its leaf, pattern, numbers in a fixed order
 * (empty when left out), thorns and fruit, joined by `_`, as `w_laurel_stagger_16_9_0.34...`.
 * It holds no `-` or `~`, which frame ids use for colour and motion.
 */
export function wreathCode(w: Wreath): string {
	const numbers = NUMBERS.map(([key]) => (w[key] === undefined ? '' : String(w[key])));
	const fruit = w.fruit
		? [w.fruit.every, w.fruit.radius, w.fruit.out, w.fruit.paint === 'dark' ? 'd' : 'b']
		: ['', '', '', ''];
	return ['w', w.shape, w.pattern, ...numbers, w.thorns ? '1' : '', ...fruit].join('_');
}

const codes = new Map<string, Wreath | null>();

/** The wreath a code names, when it reads and fits; drawn once per code. */
export function wreathOfCode(code: string): Wreath | undefined {
	const known = codes.get(code);
	if (known !== undefined) return known ?? undefined;
	const wreath = readCode(code);
	// A code from a frame id comes from anyone at the table: kept only once it fits.
	const kept = wreath && wreathFits(wreath) ? wreath : undefined;
	if (codes.size < 500) codes.set(code, kept ?? null);
	return kept;
}

function readCode(code: string): Wreath | undefined {
	const parts = code.split('_');
	if (parts.length !== 3 + NUMBERS.length + 5 || parts[0] !== 'w') return undefined;
	const [, shape, pattern, ...rest] = parts;
	const raw: Record<string, unknown> = { shape, pattern };
	NUMBERS.forEach(([key], i) => {
		if (rest[i] !== '') raw[key] = Number(rest[i]);
	});
	const after = rest.slice(NUMBERS.length);
	if (after[0] === '1') raw.thorns = true;
	else if (after[0] !== '') return undefined;
	if (after[1] !== '') {
		raw.fruit = {
			every: Number(after[1]),
			radius: Number(after[2]),
			out: Number(after[3]),
			paint: after[4] === 'd' ? 'dark' : after[4] === 'b' ? 'base' : undefined
		};
	}
	const wreath = readWreath(raw);
	// The same wreath writes the same code: anything else (extra zeros, spaces) is turned away.
	return wreath && wreathCode(wreath) === code ? wreath : undefined;
}

/** Whether parsed JSON says it is a laurel file (of any format). */
export const isLaurelFile = (json: unknown): boolean => isKindOfFile(json, LAUREL_KIND);

/** Reads a laurel file; anything but its own fields is left out. */
export function readLaurelFile(json: unknown): LaurelRead {
	if (!isKindOfFile(json, LAUREL_KIND)) return { ok: false, problem: 'not-laurel' };
	const layered = json.format === LAUREL_FORMAT;
	const read = readFileHead(json, layered ? LAUREL_FORMAT : WREATH_FORMAT);
	if (!read.ok) return read;
	if (layered) {
		const layers = readLaurelLayers(json.layers, json.shapes);
		return layers.ok ? { ok: true, laurel: { ...read.head, ...layers.drawing } } : layers;
	}
	const wreath = readWreath(json.wreath);
	if (!wreath) return { ok: false, problem: 'bad-wreath' };
	if (!wreathFits(wreath)) return { ok: false, problem: 'outside' };
	return { ok: true, laurel: { ...read.head, wreath } };
}

/** What a laurel draws as one code for a frame id. */
export const laurelCode = (laurel: LaurelFile): string =>
	'wreath' in laurel ? wreathCode(laurel.wreath) : layersCode(laurel);

/** The file Download saves and Publish sends: the laurel as Add takes it back. */
export function laurelFile(laurel: LaurelFile): Record<string, unknown> {
	if ('wreath' in laurel) return { kind: LAUREL_KIND, format: WREATH_FORMAT, ...laurel };
	const { layers, shapes, ...head } = laurel;
	return {
		kind: LAUREL_KIND,
		format: LAUREL_FORMAT,
		...head,
		...laurelLayersFile({ layers, shapes })
	};
}

export const laurelText = (laurel: LaurelFile): string =>
	`${JSON.stringify(laurelFile(laurel), null, '\t')}\n`;
