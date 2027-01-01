/**
 * A laurel made of layers (plan M245, Trevor 2027-01-01: "I think laurels should be more
 * generalized so they can be more unique"; he picked "Layers and your own shapes"): bands, rings
 * of a shape, single pieces and wreaths, drawn one over another from the bottom up, each in the
 * colour its player picks or one of its own. A ring's shape is one of the app's (pieces.ts) or
 * one its maker drew, which is kept as numbers (path.ts), so a laurel is still only data.
 *
 * A frame's id carries the whole laurel as one code (`layersCode`), as it does a wreath, so it
 * shows on every device at the table, and in a saved game, without the file. That is what the
 * limits here are for. A code leaves out every setting still at its start value: a start value
 * here never changes, or laurels people already wear would.
 */
import {
	choice,
	cleanParams,
	colour,
	range,
	toggle,
	type BackgroundParam,
	type Params
} from '#lib/core/backgrounds/params.ts';
import { isObject } from '#lib/core/data/validate.ts';
import type { FrameShape } from './frames.ts';
import {
	drawWreath,
	seeded,
	WREATH_LEAVES,
	WREATH_PATTERNS,
	type Material,
	type Wreath
} from './laurel.ts';
import {
	decodePath,
	encodePath,
	fitPath,
	GRID,
	parsePath,
	pathText,
	placePath,
	type Path
} from './path.ts';
import { isPiece, pieceOf, type Piece, type PieceId } from './pieces.ts';

export const LAUREL_LAYER_KINDS = ['band', 'ring', 'piece', 'wreath'] as const;
export type LaurelLayerKind = (typeof LAUREL_LAYER_KINDS)[number];

export interface LaurelLayer {
	kind: LaurelLayerKind;
	/** What its maker calls it, in the file alone. */
	name?: string;
	/** What a ring or a piece draws: one of the app's shapes, or one of the laurel's own by its id. */
	shape?: string;
	params: Params;
}

/** What a laurel draws: its layers, bottom first, and the shapes its maker drew for them. */
export interface LaurelDrawing {
	layers: readonly LaurelLayer[];
	shapes: Readonly<Record<string, Path>>;
}

export const MAX_LAUREL_LAYERS = 10;
export const MAX_LAUREL_SHAPES = 4;
export const MAX_LAUREL_LAYER_NAME = 40;
/** The longest code, as every device at a table is sent everyone's. */
export const MAX_LAUREL_CODE = 3000;
/** The most moves, lines and curves in all of a laurel's pieces, as a town may wear twenty. */
export const MAX_LAUREL_WORK = 5000;

const COLOURS = [
	toggle('own', 'Its own colour', false),
	{ ...colour('colour', 'Colour', '#c9a24b'), when: 'own' }
] satisfies BackgroundParam[];
const TURNS = [
	range('turn', 'Turn', 0, [0, 359, 1], 'degrees'),
	toggle('upright', 'Always upright', false),
	toggle('flip', 'Flipped', false)
];
const START = range('from', 'Starts at', 0, [0, 359, 1], 'degrees');
const LENGTH = range('length', 'Goes round', 360, [10, 360, 1], 'degrees');
const named = (ids: readonly string[], names: readonly string[]) =>
	Object.fromEntries(ids.map((id, i) => [id, names[i]]));

export interface LaurelLayerSet {
	label: string;
	/** Its letter in a code. */
	code: string;
	/** Whether it draws a shape. */
	shaped: boolean;
	params: readonly BackgroundParam[];
}

export const LAUREL_LAYERS: Readonly<Record<LaurelLayerKind, LaurelLayerSet>> = {
	band: {
		label: 'Band',
		code: 'b',
		shaped: false,
		params: [
			choice('look', 'Look', 'plain', {
				plain: 'Metal',
				line: 'Flat',
				rope: 'Rope',
				wave: 'Wavy',
				beads: 'Beads'
			}),
			range('radius', 'Distance out', 39, [34, 49, 0.1], 'count'),
			range('width', 'Width', 4, [0.5, 10, 0.1], 'count'),
			range('count', 'Twists, waves or beads', 44, [3, 90, 1], 'count'),
			START,
			LENGTH,
			...COLOURS
		]
	},
	ring: {
		label: 'Ring of shapes',
		code: 'r',
		shaped: true,
		params: [
			range('count', 'How many', 14, [1, 60, 1], 'count'),
			range('radius', 'Distance out', 42, [34, 49, 0.1], 'count'),
			range('size', 'Size', 14, [2, 30, 0.1], 'count'),
			range('every', 'Another size every', 0, [0, 6, 1], 'count'),
			range('other', 'That size', 0.7, [0.3, 2, 0.05], 'times'),
			range('grow', 'Grows along the way', 1, [0.3, 3, 0.05], 'times'),
			...TURNS,
			START,
			LENGTH,
			toggle('mirror', 'Both sides alike', false),
			range('uneven', 'Uneven', 0, [0, 1, 0.05], 'percent'),
			...COLOURS
		]
	},
	piece: {
		label: 'Single piece',
		code: 'p',
		shaped: true,
		params: [
			range('at', 'Where', 0, [0, 359, 1], 'degrees'),
			range('radius', 'Distance out', 40, [30, 49, 0.1], 'count'),
			range('size', 'Size', 20, [2, 36, 0.1], 'count'),
			...TURNS,
			...COLOURS
		]
	},
	wreath: {
		label: 'Wreath',
		code: 'w',
		shaped: false,
		params: [
			choice(
				'shape',
				'Leaves',
				'laurel',
				named(WREATH_LEAVES, ['Bay', 'Round', 'Ivy', 'Feathers', 'Rose'])
			),
			choice(
				'pattern',
				'Arranged',
				'stagger',
				named(WREATH_PATTERNS, ['In pairs', 'Staggered', 'In turn', 'Outside only'])
			),
			range('nodes', 'How many', 16, [4, 40, 1], 'count'),
			range('length', 'Length', 9, [2, 20, 0.1], 'count'),
			range('width', 'Width', 0.34, [0.1, 1, 0.01], 'percent'),
			range('outerAngle', 'Outer lean', 30, [0, 80, 1], 'degrees'),
			range('innerAngle', 'Inner lean', 26, [0, 80, 1], 'degrees'),
			range('innerScale', 'Inner size', 0.8, [0.3, 1.5, 0.05], 'percent'),
			range('stemRadius', 'Distance out', 43.4, [36, 47, 0.1], 'count'),
			range('stemWidth', 'Stem', 1.3, [0, 4, 0.1], 'count'),
			range('ink', 'Outline', 1.3, [0, 3, 0.1], 'count'),
			range('wave', 'Wavy', 0, [0, 3, 0.1], 'count'),
			range('jitter', 'Uneven', 0, [0, 30, 1], 'degrees'),
			toggle('thorns', 'Thorns', false),
			range('every', 'A berry every', 0, [0, 10, 1], 'count'),
			range('berry', 'Berry size', 1.9, [0.5, 3, 0.1], 'count'),
			range('berryOut', 'Berries stand out', 1.5, [0, 6, 0.1], 'count'),
			toggle('berryLight', 'Lighter berries', false),
			...COLOURS
		]
	}
};

const KIND_OF_CODE = new Map(LAUREL_LAYER_KINDS.map((kind) => [LAUREL_LAYERS[kind].code, kind]));

const num = (params: Params, id: string) => Number(params[id]);

/** A new layer of `kind` with every setting as it starts. */
export const laurelLayer = (kind: LaurelLayerKind, shape = 'star'): LaurelLayer => ({
	kind,
	...(LAUREL_LAYERS[kind].shaped ? { shape } : {}),
	params: cleanParams(LAUREL_LAYERS[kind], undefined)
});

/** The colours of a layer: its player's, or its own with the shades of a laurel's. */
function materialOf({ params }: LaurelLayer, picked: Material): Material {
	if (!params.own) return picked;
	const base = String(params.colour);
	const mixed = (share: number, into: string) => `color-mix(in oklch, ${base} ${share}%, ${into})`;
	return [base, mixed(62, 'white'), mixed(65, 'black'), mixed(32, 'black')];
}

const round = (n: number) => Math.round(n * 100) / 100;
/** A point `r` from the centre, `degrees` clockwise from the top. */
const at = (r: number, degrees: number): [number, number] => {
	const radians = (degrees * Math.PI) / 180;
	return [round(50 + r * Math.sin(radians)), round(50 - r * Math.cos(radians))];
};

/** A line round the token at a radius that may change with the angle. */
function trace(radius: (degrees: number) => number, from: number, length: number): string {
	const points = Array.from({ length: 181 }, (_, i) => {
		const degrees = from + (length * i) / 180;
		return at(radius(degrees), degrees).join(' ');
	});
	return `M${points.join('L')}${length >= 360 ? 'Z' : ''}`;
}

function drawBand({ params }: LaurelLayer, [base, light, dark, ink]: Material): FrameShape[] {
	const [r, w, count] = [num(params, 'radius'), num(params, 'width'), num(params, 'count')];
	const [from, length] = [num(params, 'from'), num(params, 'length')];
	const step = length / count;
	if (params.look === 'beads') {
		// One more closes an open band, so both its ends have a bead.
		const beads = Array.from({ length: count + (length < 360 ? 1 : 0) }, (_, i) => {
			const [x, y] = at(r, from + i * step);
			const half = round(w / 2);
			return `M${round(x - half)} ${y}a${half} ${half} 0 1 0 ${2 * half} 0a${half} ${half} 0 1 0 ${-2 * half} 0Z`;
		}).join('');
		return [{ shape: 'path', d: beads, fill: base, stroke: ink, width: 0.7 }];
	}
	const wave = params.look === 'wave' ? 1.2 : 0;
	const path = (out: number) =>
		trace(
			(degrees) => r + out + wave * Math.sin((((degrees - from) * count) / length) * 2 * Math.PI),
			from,
			length
		);
	const line = path(0);
	const body: FrameShape = { shape: 'path', d: line, stroke: base, width: w };
	if (params.look === 'line') return [body];
	const shapes: FrameShape[] = [
		{ shape: 'path', d: line, stroke: ink, width: round(w + 1.4) },
		body
	];
	if (params.look !== 'rope') {
		if (w > 1.5) {
			const thin = round(w * 0.28);
			shapes.push(
				{ shape: 'path', d: path(w * 0.25), stroke: light, width: thin, opacity: 0.85 },
				{ shape: 'path', d: path(-w * 0.33), stroke: dark, width: thin, opacity: 0.6 }
			);
		}
		return shapes;
	}
	let twists = '';
	let shine = '';
	for (let i = 0; i < count; i++) {
		const start = from + i * step;
		const point = (out: number, along: number) => at(r + out * w, start + along * step).join(' ');
		twists += `M${point(-0.5, 0)}Q${point(0.1, 0.2)} ${point(0.5, 1.25)}`;
		shine += `M${point(-0.1, 0.75)}L${point(0.28, 1.35)}`;
	}
	shapes.push(
		{ shape: 'path', d: twists, stroke: ink, width: 0.75 },
		{ shape: 'path', d: shine, stroke: light, width: 0.9 }
	);
	return shapes;
}

/** Every copy of a layer's shape: where round the token, how big, how turned. */
interface Copy {
	degrees: number;
	radius: number;
	size: number;
	turn: number;
	flip: boolean;
	through: number;
}

function copies({ kind, params }: LaurelLayer): Copy[] {
	const radius = num(params, 'radius');
	const size = num(params, 'size');
	const own = num(params, 'turn');
	const flip = params.flip === true;
	const turned = (degrees: number) => (params.upright ? 0 : degrees) + own;
	if (kind === 'piece') {
		const degrees = num(params, 'at');
		return [{ degrees, radius, size, turn: turned(degrees), flip, through: 0 }];
	}
	const [count, length] = [num(params, 'count'), num(params, 'length')];
	const step = length / (length < 360 ? Math.max(1, count - 1) : count);
	const every = num(params, 'every');
	const uneven = num(params, 'uneven');
	const rand = seeded(9);
	return Array.from({ length: count }, (_, i): Copy[] => {
		const along = count > 1 ? i / (count - 1) : 0;
		const shake = (most: number) => (uneven ? (rand() - 0.5) * uneven * most : 0);
		const degrees = num(params, 'from') + i * step + shake(step * 0.6);
		const copy: Copy = {
			degrees,
			radius: radius + shake(3),
			size:
				size *
				(1 + (num(params, 'grow') - 1) * along) *
				(every && i % every === every - 1 ? num(params, 'other') : 1) *
				(1 + shake(0.4)),
			turn: turned(degrees) + shake(60),
			flip,
			through: i / count
		};
		return params.mirror
			? [copy, { ...copy, degrees: -degrees, turn: -copy.turn, flip: !flip }]
			: [copy];
	}).flat();
}

const PARTS = ['dim', 'full', 'lit', 'line'] as const satisfies readonly (keyof Piece)[];

/** What a shape is made of, and its box: 100 about its middle, or a drawn one's grid. */
function shapeOf(shape: string, shapes: LaurelDrawing['shapes']) {
	return Object.hasOwn(shapes, shape)
		? { piece: (): Piece => ({ full: shapes[shape] }), box: GRID, middle: GRID / 2 }
		: { piece: (through: number) => pieceOf(shape as PieceId, through), box: 100, middle: 0 };
}

/** Each part is one path however many copies there are, as with a wreath's leaves. */
function drawCopies(
	shape: string,
	all: readonly Copy[],
	shapes: LaurelDrawing['shapes'],
	[base, light, dark, ink]: Material
): FrameShape[] {
	const { piece, box, middle } = shapeOf(shape, shapes);
	const d = { dim: '', full: '', lit: '', line: '' };
	for (const { degrees, radius, size, turn, flip, through } of all) {
		const [x, y] = at(radius, degrees);
		const parts = piece(through);
		for (const part of PARTS) {
			const path = parts[part];
			if (path) d[part] += placePath(path, middle, { x, y, scale: size / box, turn, flip });
		}
	}
	const drawn: FrameShape[] = [];
	if (d.dim) drawn.push({ shape: 'path', d: d.dim, fill: dark, stroke: ink, width: 1.1 });
	if (d.full) {
		drawn.push({ shape: 'path', d: d.full, fill: ink, stroke: ink, width: 1.5 });
		drawn.push({ shape: 'path', d: d.full, fill: base });
	}
	if (d.lit) drawn.push({ shape: 'path', d: d.lit, fill: light, opacity: 0.95 });
	if (d.line) drawn.push({ shape: 'path', d: d.line, stroke: dark, width: 0.5, opacity: 0.9 });
	return drawn;
}

/** A wreath layer's settings as the wreath they are. */
function wreathOf({ params }: LaurelLayer): Wreath {
	const { shape, pattern, every, berry, berryOut, berryLight, thorns, ...numbers } = params;
	return {
		// Its own colour comes along unread: a wreath is drawn in the colours it is given.
		...(numbers as unknown as Pick<Wreath, 'nodes' | 'length' | 'width' | 'outerAngle'>),
		shape: shape as Wreath['shape'],
		pattern: pattern as Wreath['pattern'],
		...(thorns ? { thorns: true } : {}),
		...(every
			? {
					fruit: {
						every: Number(every),
						radius: Number(berry),
						out: Number(berryOut),
						paint: berryLight ? 'base' : 'dark'
					}
				}
			: {})
	};
}

/** A wreath by itself as a layer, which draws as it does, to the nearest step of each setting. */
export function layerOfWreath({ fruit, thorns, ...wreath }: Wreath): LaurelLayer {
	const inner = wreath.pattern === 'stagger' ? 0.8 : 0.85;
	return {
		kind: 'wreath',
		params: cleanParams(LAUREL_LAYERS.wreath, {
			innerAngle: wreath.outerAngle,
			innerScale: inner,
			...wreath,
			thorns: !!thorns,
			...(fruit
				? {
						every: fruit.every,
						berry: fruit.radius,
						berryOut: fruit.out,
						berryLight: fruit.paint === 'base'
					}
				: {})
		})
	};
}

/** A laurel's shapes, from its bottom layer up, `picked` being the colour its player chose. */
export function drawLaurelLayers(
	{ layers, shapes }: LaurelDrawing,
	picked: Material
): FrameShape[] {
	return layers.flatMap((layer) => {
		const material = materialOf(layer, picked);
		if (layer.kind === 'band') return drawBand(layer, material);
		if (layer.kind === 'wreath') return drawWreath(wreathOf(layer), material);
		return drawCopies(layer.shape ?? '', copies(layer), shapes, material);
	});
}

/** One shape by itself, filling the box a laurel is drawn in, as the builder's tiles show it. */
export const drawLaurelShape = (
	shape: string,
	shapes: LaurelDrawing['shapes'],
	material: Material
): FrameShape[] =>
	drawCopies(
		shape,
		[{ degrees: 0, radius: 0, size: 84, turn: 0, flip: false, through: 0.25 }],
		shapes,
		material
	);

/** How many moves, lines and curves a layer's shapes are in all. */
function work(layer: LaurelLayer, shapes: LaurelDrawing['shapes']): number {
	if (!LAUREL_LAYERS[layer.kind].shaped) return 0;
	const parts = shapeOf(layer.shape ?? '', shapes).piece(0.25);
	const each = PARTS.reduce((sum, part) => sum + (parts[part]?.length ?? 0), 0);
	return each * copies(layer).length;
}

export type LaurelLayersProblem = 'no-layers' | 'bad-layer' | 'bad-shape' | 'too-much';

/** What stops layers from being a laurel together, or undefined. */
export function laurelLayersProblem(drawing: LaurelDrawing): LaurelLayersProblem | undefined {
	if (!drawing.layers.length) return 'no-layers';
	const all = drawing.layers.reduce((sum, layer) => sum + work(layer, drawing.shapes), 0);
	return all > MAX_LAUREL_WORK || layersCode(drawing).length > MAX_LAUREL_CODE
		? 'too-much'
		: undefined;
}

/** What a shape its maker drew may be called: never as one of the app's. */
export const isOwnShapeId = (id: string): boolean =>
	/^[a-z][a-z0-9-]{0,39}$/.test(id) && !isPiece(id);

/** A drawn shape from its SVG path, or undefined when it can't be read. */
export function readLaurelShape(path: unknown): Path | undefined {
	const parsed = typeof path === 'string' ? parsePath(path) : undefined;
	return parsed && fitPath(parsed);
}

const isKind = (raw: unknown): raw is LaurelLayerKind =>
	(LAUREL_LAYER_KINDS as readonly unknown[]).includes(raw);

function readLayer(raw: unknown, shapes: LaurelDrawing['shapes']): LaurelLayer | undefined {
	if (!isObject(raw) || !isKind(raw.kind)) return undefined;
	const { kind, shape } = raw;
	const set = LAUREL_LAYERS[kind];
	if (
		set.shaped &&
		!(typeof shape === 'string' && (isPiece(shape) || Object.hasOwn(shapes, shape)))
	)
		return undefined;
	const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_LAUREL_LAYER_NAME) : '';
	return {
		kind,
		...(name ? { name } : {}),
		...(set.shaped ? { shape: String(shape) } : {}),
		params: cleanParams(set, raw.params)
	};
}

export type LaurelLayersRead =
	| { ok: true; drawing: LaurelDrawing }
	| { ok: false; problem: LaurelLayersProblem; where?: string };

/** A shared laurel's layers and shapes, as `readLaurelParts` reads them, within every limit. */
export function readLaurelLayers(rawLayers: unknown, rawShapes: unknown): LaurelLayersRead {
	const read = readLaurelParts(rawLayers, rawShapes);
	const problem = read.ok ? laurelLayersProblem(read.drawing) : undefined;
	return problem ? { ok: false, problem, where: 'layers' } : read;
}

/**
 * Layers and shapes with every setting inside its range and every path as plain numbers, though
 * they may be too much together, as the builder keeps them while someone works.
 */
export function readLaurelParts(rawLayers: unknown, rawShapes: unknown): LaurelLayersRead {
	const shapes: Record<string, Path> = {};
	if (rawShapes !== undefined) {
		const list = isObject(rawShapes) ? Object.entries(rawShapes) : [];
		if (!isObject(rawShapes) || list.length > MAX_LAUREL_SHAPES)
			return { ok: false, problem: 'bad-shape', where: 'shapes' };
		for (const [id, path] of list) {
			const shape = isOwnShapeId(id) ? readLaurelShape(path) : undefined;
			if (!shape) return { ok: false, problem: 'bad-shape', where: `shapes.${id.slice(0, 40)}` };
			shapes[id] = shape;
		}
	}
	if (!Array.isArray(rawLayers) || rawLayers.length > MAX_LAUREL_LAYERS)
		return { ok: false, problem: 'bad-layer', where: 'layers' };
	const layers: LaurelLayer[] = [];
	for (const [i, raw] of rawLayers.entries()) {
		const layer = readLayer(raw, shapes);
		if (!layer) return { ok: false, problem: 'bad-layer', where: `layers[${i}]` };
		layers.push(layer);
	}
	return { ok: true, drawing: { layers, shapes } };
}

/** The layers and shapes as a file holds them. */
export const laurelLayersFile = ({ layers, shapes }: LaurelDrawing): Record<string, unknown> => ({
	layers,
	...(Object.keys(shapes).length
		? {
				shapes: Object.fromEntries(Object.entries(shapes).map(([id, path]) => [id, pathText(path)]))
			}
		: {})
});

/** What every such code starts with; a wreath's own starts `w_`. */
export const LAYERS_CODE = 'l;';

/**
 * Layers as one code for a frame id: each layer's letter, its shape and its settings in order,
 * the ones at their start value left empty, as `l;b__39__52;rstar_12`; then each drawn shape in
 * use, which a layer names by its number. It holds no `~`, nor a `-`, which the id uses itself.
 */
export function layersCode({ layers, shapes }: LaurelDrawing): string {
	const used = [...new Set(layers.flatMap(({ shape }) => shape ?? []))].filter((id) =>
		Object.hasOwn(shapes, id)
	);
	const parts = layers.map(({ kind, shape = '', params }) => {
		const set = LAUREL_LAYERS[kind];
		const values = set.params.map((p) => {
			const value = params[p.id];
			if (value === p.value) return '';
			if (typeof value === 'boolean') return value ? '1' : '0';
			return String(value).replace('#', '');
		});
		while (values.at(-1) === '') values.pop();
		const own = used.indexOf(shape);
		return [set.code + (own < 0 ? shape : String(own)), ...values].join('_');
	});
	return LAYERS_CODE + [...parts, ...used.map((id) => `#${encodePath(shapes[id])}`)].join(';');
}

function layerOfCode(text: string, shapes: LaurelDrawing['shapes']): LaurelLayer | undefined {
	const [head, ...values] = text.split('_');
	const kind = KIND_OF_CODE.get(head[0]);
	if (!kind) return undefined;
	const set = LAUREL_LAYERS[kind];
	const shape = head.slice(1);
	if (values.length > set.params.length) return undefined;
	const params: Record<string, unknown> = {};
	set.params.forEach((p, i) => {
		const value = values[i];
		if (!value) return;
		if (p.type === 'toggle') params[p.id] = value === '1';
		else if (p.type === 'range') params[p.id] = Number(value);
		else params[p.id] = p.type === 'colour' ? `#${value}` : value;
	});
	const own = /^\d$/.test(shape) ? `s${shape}` : shape;
	return readLayer({ kind, params, ...(shape ? { shape: own } : {}) }, shapes);
}

const codes = new Map<string, LaurelDrawing | null>();

/** The layers a code names, read once per code. */
export function layersOfCode(code: string): LaurelDrawing | undefined {
	const known = codes.get(code);
	if (known !== undefined) return known ?? undefined;
	const drawing = readCode(code);
	if (codes.size < 500) codes.set(code, drawing ?? null);
	return drawing;
}

/**
 * The layers a code names. It comes from anyone at the table, so it is read as a file's are, and
 * one that `layersCode` wouldn't write is refused.
 */
function readCode(code: string): LaurelDrawing | undefined {
	if (!code.startsWith(LAYERS_CODE) || code.length > MAX_LAUREL_CODE) return undefined;
	const parts = code.slice(LAYERS_CODE.length).split(';');
	const drawn = parts.filter((part) => part.startsWith('#'));
	const written = parts.slice(0, parts.length - drawn.length);
	if (drawn.length > MAX_LAUREL_SHAPES || written.length > MAX_LAUREL_LAYERS) return undefined;
	const shapes: Record<string, Path> = {};
	for (const [i, part] of drawn.entries()) {
		const path = decodePath(part.slice(1));
		if (!path) return undefined;
		shapes[`s${i}`] = path;
	}
	const layers: LaurelLayer[] = [];
	for (const part of written) {
		const layer = layerOfCode(part, shapes);
		if (!layer) return undefined;
		layers.push(layer);
	}
	const drawing = { layers, shapes };
	if (laurelLayersProblem(drawing) || layersCode(drawing) !== code) return undefined;
	return drawing;
}

/** Whether a code holds a shape someone drew, which others may report. */
export const hasDrawnShape = (code: string): boolean =>
	code.startsWith(LAYERS_CODE) && code.includes(';#');
