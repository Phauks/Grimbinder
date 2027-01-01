/**
 * A board background made of layers (M201, Trevor 2026-12-25: "We should make it so backgrounds
 * like those built into the app can be workshop items"): a colour, clouds, a glow, falling or
 * drifting particles, lightning, someone's own picture, drawn one over another from the bottom
 * up. This file holds the kinds of layer there are, what each can be set to, and the check that
 * cleans up a shared one. The app draws every kind itself but one, so a file holds only settings and
 * pictures: a shader layer also holds its author's code, checked by shader-check.ts. The drawing
 * is in features/board/moving/scenes/.
 */
import { isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	choice,
	cleanParams,
	colour,
	range,
	toggle,
	type BackgroundParam,
	type Params
} from './params.ts';
import { MAX_SHADER_WORK } from './shader-check.ts';
import { FIRST_SHADER, readShader, shaderCheck, type ShaderSource } from './shader-layer.ts';

export const LAYER_KINDS = [
	'colour',
	'clouds',
	'glow',
	'grain',
	'particles',
	'lightning',
	'meteors',
	'picture',
	'shader'
] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];

export interface Layer {
	kind: LayerKind;
	name: string;
	/** Drawn only by day or only at night, on a board whose game has nights; always when left out. */
	shows?: LayerTime;
	params: Params;
	/** A picture layer's own picture, held in the file as `data:image/…`. */
	picture?: string;
	/** A shader layer's code and the settings its author made; `params` says what each is set to. */
	shader?: ShaderSource;
}

/** When a layer shows (Trevor, 2026-12-31: a game's background "changes at night"). */
export const LAYER_TIMES = ['day', 'night'] as const;
export type LayerTime = (typeof LAYER_TIMES)[number];
const isLayerTime = (raw: unknown): raw is LayerTime =>
	(LAYER_TIMES as readonly unknown[]).includes(raw);

/** The layers that show now. Setup, a game with no nights and a preview count as day. */
export const layersAt = (layers: readonly Layer[], night: boolean): readonly Layer[] =>
	layers.some((l) => l.shows)
		? layers.filter((l) => !l.shows || l.shows === (night ? 'night' : 'day'))
		: layers;

/** Settings shown together under one heading. */
export interface ParamGroup {
	heading: string;
	params: readonly BackgroundParam[];
}
export interface LayerSet {
	label: string;
	groups: readonly ParamGroup[];
	/** Every setting of every group. */
	params: readonly BackgroundParam[];
}

const when = (id: string, param: BackgroundParam, is?: string): BackgroundParam => ({
	...param,
	when: id,
	...(is ? { whenIs: is } : {})
});
const layerSet = (label: string, groups: Record<string, BackgroundParam[]>): LayerSet => ({
	label,
	groups: Object.entries(groups).map(([heading, params]) => ({ heading, params })),
	params: Object.values(groups).flat()
});

/** The arms of a spiral, the same on clouds and on the particles that follow them. */
const SPIRAL = [
	range('arms', 'Arms', 3, [1, 7, 1], 'count'),
	range('twist', 'Twist', 1, [0.2, 2.5, 0.05], 'times'),
	range('spin', 'Spin', 0.35, [0, 1.5, 0.05], 'times')
];
const strength = range('strength', 'Strength', 1, [0, 1.5, 0.05], 'percent');
const PLACE = [
	range('x', 'Across', 0, [-1, 1, 0.01], 'percent'),
	range('y', 'Up', 0, [-1, 1, 0.01], 'percent')
];

export const LAYERS: Readonly<Record<LayerKind, LayerSet>> = {
	colour: layerSet('Colour', {
		Colours: [
			colour('top', 'Top', '#2b3f5e'),
			colour('bottom', 'Bottom', '#0a1428'),
			toggle('round', 'From the middle out', false)
		]
	}),
	clouds: layerSet('Clouds', {
		Colours: [
			colour('thin', 'Thin', '#22324c'),
			colour('middle', 'Middle', '#374b69'),
			colour('thick', 'Thick', '#52688a'),
			toggle('glows', 'Glows', false),
			strength
		],
		Shape: [
			choice('where', 'Where', 'all', {
				all: 'Everywhere',
				bottom: 'From the bottom',
				top: 'From the top',
				middle: 'In the middle',
				edges: 'At the edges',
				band: 'A band across'
			}),
			range('reach', 'Reach', 1, [0.1, 2, 0.05], 'times'),
			range('amount', 'How much', 0.5, [0, 1, 0.01], 'percent'),
			range('contrast', 'Contrast', 1.5, [0.5, 3, 0.05], 'times'),
			range('softness', 'Softness', 0.4, [0.1, 1.5, 0.05], 'times'),
			range('across', 'Stretch across', 2, [0.3, 6, 0.05], 'times'),
			range('up', 'Stretch up', 2, [0.3, 6, 0.05], 'times'),
			range('detail', 'Detail', 4, [1, 6, 1], 'count'),
			range('curl', 'Curl', 0, [0, 2, 0.05], 'times')
		],
		Movement: [
			range('sideways', 'Sideways', 0, [-1, 1, 0.005], 'times'),
			range('rise', 'Up and down', 0, [-1, 1, 0.005], 'times'),
			range('churn', 'Churn', 0.04, [0, 0.5, 0.005], 'times')
		],
		Spiral: [
			toggle('spiral', 'Wound into a spiral', false),
			...SPIRAL.map((p) => when('spiral', p)),
			when('spiral', range('hole', 'Hole in the middle', 0, [0, 0.5, 0.01], 'percent'))
		]
	}),
	glow: layerSet('Glow', {
		Glow: [
			colour('colour', 'Colour', '#dfe9ff'),
			range('size', 'Size', 0.2, [0.05, 1, 0.01], 'percent'),
			strength,
			toggle('ring', 'Ring', false),
			range('pulse', 'Slow pulse', 0, [0, 1, 0.05], 'percent')
		],
		Place: PLACE
	}),
	grain: layerSet('Grain', {
		Grain: [
			range('size', 'Size', 1.4, [1, 6, 0.1], 'times'),
			range('strength', 'Strength', 0.6, [0, 1, 0.05], 'percent')
		]
	}),
	particles: layerSet('Particles', {
		Look: [
			choice('look', 'Kind', 'spark', {
				spark: 'Sparks',
				dot: 'Soft dots',
				streak: 'Streaks',
				ring: 'Splashes',
				leaf: 'Leaves'
			}),
			colour('colour', 'Colour', '#ffffff'),
			colour('second', 'Second colour', '#cfe0ff'),
			range('count', 'How many', 500, [10, 12000, 10], 'count'),
			range('size', 'Size', 8, [2, 200, 1], 'count'),
			range('vary', 'Smaller far away', 0.7, [0, 0.95, 0.01], 'percent'),
			range('far', 'How many are far away', 2, [1, 10, 0.1], 'times'),
			toggle('glows', 'Glow', true),
			strength
		],
		Movement: [
			choice('path', 'Path', 'straight', {
				straight: 'Straight',
				drift: 'Drifting about',
				spiral: 'Into a spiral',
				turn: 'Turning like the sky'
			}),
			when('path', range('towards', 'Direction', 180, [0, 360, 1], 'degrees'), 'straight'),
			range('speed', 'Speed', 0.1, [0, 10, 0.01], 'times'),
			range('sway', 'Sway', 0, [0, 3, 0.05], 'times'),
			range('twinkle', 'Twinkle', 0, [0, 1, 0.05], 'percent'),
			toggle('fade', 'Fade in and out', false),
			when('path', toggle('low', 'Only along the bottom', false), 'drift'),
			...SPIRAL.map((p) => when('path', p, 'spiral'))
		]
	}),
	lightning: layerSet('Lightning', {
		Lightning: [
			colour('colour', 'Colour', '#cfd8ff'),
			range('perMinute', 'How many a minute', 3, [0, 12, 1], 'perMinute')
		]
	}),
	meteors: layerSet('Shooting stars', {
		'Shooting stars': [
			colour('colour', 'Colour', '#fff2d9'),
			range('perMinute', 'How many a minute', 4, [0, 15, 1], 'perMinute')
		]
	}),
	picture: layerSet('Picture', {
		Picture: [
			range('size', 'Size', 0.6, [0.05, 2, 0.01], 'percent'),
			range('strength', 'Strength', 1, [0, 1, 0.05], 'percent'),
			range('turn', 'Turn', 0, [-1, 1, 0.01], 'times'),
			toggle('repeat', 'Repeats like wallpaper', false)
		],
		Place: PLACE
	}),
	// Its settings are its author's own (paramsOf).
	shader: layerSet('Shader', {})
};

/** The settings of a layer: its kind's, or for a shader the ones its author made. */
export const groupsOf = ({ kind, shader }: Layer): readonly ParamGroup[] =>
	shader ? [{ heading: 'Settings', params: shader.settings }] : LAYERS[kind].groups;

export const MAX_LAYERS = 10;
export const MAX_LAYER_NAME = 40;
/** The most of one kind, for how much a slow device can draw and how often a board may flash. */
export const MOST_OF: Readonly<Partial<Record<LayerKind, number>>> = {
	colour: 2,
	clouds: 4,
	glow: 4,
	grain: 1,
	particles: 4,
	lightning: 1,
	meteors: 1,
	picture: 4,
	shader: 2
};
/** The most particles in all of a background's layers together. */
export const MAX_PARTICLES = 12_000;
/** The most of the board all its particles may cover, one beside another: whole boards. */
export const MAX_PARTICLE_COVER = 8;

const num = (params: Params, id: string): number => Number(params[id] ?? 0);

/**
 * How many times over a layer's particles would cover the board side by side, which is what they
 * cost to draw: far ones are smaller, and a spark's halo is three times its size.
 */
export function particleCover({ params }: Layer): number {
	const size = num(params, 'size') / 1000;
	const vary = num(params, 'vary');
	const far = num(params, 'far');
	const mean =
		(1 - vary) ** 2 + (2 * vary * (1 - vary)) / (far + 1) + (vary * vary) / (2 * far + 1);
	const shape = params.look === 'spark' ? 9 : params.look === 'streak' ? 0.05 : 1;
	return num(params, 'count') * size * size * mean * shape;
}

/**
 * What stops layers from being kept together: too many particles, too much of them, or shaders
 * that are too much work for each dot between them.
 */
export type LayersLimit = 'particles' | 'cover' | 'work';

/** The work a layer's shader does for one dot, or 0 while it can't be drawn. */
function shaderWork({ shader }: Layer): number {
	const check = shader && shaderCheck(shader);
	return check?.ok ? check.work : 0;
}

export function layersLimit(layers: readonly Layer[]): LayersLimit | undefined {
	const particles = layers.filter((l) => l.kind === 'particles');
	if (particles.reduce((sum, l) => sum + num(l.params, 'count'), 0) > MAX_PARTICLES)
		return 'particles';
	if (particles.reduce((sum, l) => sum + particleCover(l), 0) > MAX_PARTICLE_COVER) return 'cover';
	return layers.reduce((sum, l) => sum + shaderWork(l), 0) > MAX_SHADER_WORK ? 'work' : undefined;
}

const LIMIT_PROBLEMS: Readonly<Record<LayersLimit, string>> = {
	particles: `may have ${MAX_PARTICLES} particles in all at most`,
	cover: 'has particles too big for how many there are',
	work: 'has shaders that are too much work together'
};

/** What is wrong with a background's layers together, or undefined. */
export function layersProblem(layers: readonly Layer[]): string | undefined {
	if (layers.length === 0) return 'needs at least one layer';
	if (layers.length > MAX_LAYERS) return `may have ${MAX_LAYERS} layers at most`;
	for (const kind of LAYER_KINDS) {
		const most = MOST_OF[kind];
		if (most && layers.filter((l) => l.kind === kind).length > most)
			return `may have ${most} of ${LAYERS[kind].label} at most`;
	}
	const limit = layersLimit(layers);
	return limit && LIMIT_PROBLEMS[limit];
}

/** A new layer of `kind` with every setting as it starts; a picture layer's needs its picture. */
export const layerFrom = (kind: LayerKind, picture?: string): Layer => ({
	kind,
	name: LAYERS[kind].label,
	params: cleanParams(
		kind === 'shader' ? { params: FIRST_SHADER.settings } : LAYERS[kind],
		undefined
	),
	...(picture ? { picture } : {}),
	...(kind === 'shader' ? { shader: FIRST_SHADER } : {})
});

const isLayerKind = (kind: unknown): kind is LayerKind =>
	typeof kind === 'string' && (LAYER_KINDS as readonly string[]).includes(kind);

/** One layer cleaned up, every setting present and inside its limits, or what is wrong with it. */
function readLayer(raw: unknown, unfinished: boolean): Layer | string {
	if (!isObject(raw)) return 'is an object';
	if (!isLayerKind(raw.kind)) return 'is not a kind of layer this app draws';
	const { kind } = raw;
	const given = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_LAYER_NAME) : '';
	const layer: Layer = {
		kind,
		name: given || LAYERS[kind].label,
		...(isLayerTime(raw.shows) ? { shows: raw.shows } : {}),
		params: cleanParams(LAYERS[kind], raw.params)
	};
	if (kind === 'shader') {
		const shader = readShader(raw.shader, unfinished);
		if (typeof shader === 'string') return shader;
		return { ...layer, params: cleanParams({ params: shader.settings }, raw.params), shader };
	}
	if (kind !== 'picture') return layer;
	if (typeof raw.picture !== 'string' || !isSafeDataPicture(raw.picture))
		return 'needs a picture held in the file, a PNG, JPEG or WebP of 1024 pixels a side at most';
	return { ...layer, picture: raw.picture };
}

export type LayersRead =
	{ ok: true; layers: Layer[] } | { ok: false; where: string; problem: string };

/**
 * A background's layers as shared, bottom first, or the first thing wrong with them.
 * `unfinished`: ones still being worked on, which may be over a limit or hold a shader that
 * doesn't pass yet.
 */
export function readLayers(raw: unknown, unfinished = false): LayersRead {
	if (!Array.isArray(raw)) return { ok: false, where: 'layers', problem: 'must be a list' };
	// Counted before any is read, so a list of thousands is never gone through.
	if (raw.length > MAX_LAYERS)
		return { ok: false, where: 'layers', problem: `may have ${MAX_LAYERS} layers at most` };
	const layers: Layer[] = [];
	for (const [i, item] of raw.entries()) {
		const layer = readLayer(item, unfinished);
		if (typeof layer === 'string') return { ok: false, where: `layers[${i}]`, problem: layer };
		layers.push(layer);
	}
	const problem = unfinished ? undefined : layersProblem(layers);
	return problem ? { ok: false, where: 'layers', problem } : { ok: true, layers };
}

const MOVES: Readonly<Record<LayerKind, readonly string[]>> = {
	colour: [],
	clouds: ['sideways', 'rise', 'churn'],
	glow: ['pulse'],
	grain: [],
	particles: ['speed', 'sway', 'twinkle'],
	lightning: ['perMinute'],
	meteors: ['perMinute'],
	picture: ['turn'],
	shader: []
};

/** Whether anything in it ever moves; a background that doesn't is drawn once. */
export const layersMove = (layers: readonly Layer[]): boolean =>
	layers.some(
		({ kind, params }) =>
			kind === 'shader' ||
			MOVES[kind].some((id) => num(params, id) !== 0) ||
			(kind === 'clouds' && params.spiral === true && num(params, 'spin') !== 0)
	);

const PLAIN: readonly LayerKind[] = ['colour', 'glow', 'picture'];

/**
 * Whether it is only still colours, glows and pictures, which are drawn once on a plain canvas:
 * it looks the same, and a device without a graphics card doesn't wait for three.js to draw it.
 */
export const layersPlain = (layers: readonly Layer[]): boolean =>
	!layersMove(layers) && layers.every(({ kind }) => PLAIN.includes(kind));

/** Two colours to stand in for a background until it is drawn, top then bottom. */
export function layersFallback(layers: readonly Layer[]): [string, string] {
	const base = layers.findLast((l) => l.kind === 'colour');
	if (base) return [String(base.params.top), String(base.params.bottom)];
	const shader = layers.find((l) => l.kind === 'shader');
	const [top = '#000000', bottom = top] = (shader?.shader?.settings ?? [])
		.filter(({ type }) => type === 'colour')
		.map(({ id }) => String(shader?.params[id]));
	return [top, bottom];
}
