import { describe, expect, it } from 'vitest';
import { readBackgroundFile } from './background-file.ts';
import {
	LAYER_KINDS,
	layerFrom,
	LAYERS,
	layersAt,
	layersMove,
	layersPlain,
	MAX_LAYERS,
	MAX_PARTICLES,
	readLayers
} from './layers.ts';
import { paramOff } from './params.ts';
import { FIRST_SHADER } from './shader-layer.ts';

const DOT =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const layer = (kind: string, params: object = {}, rest: object = {}) => ({ kind, params, ...rest });
const problem = (layers: unknown) => {
	const read = readLayers(layers);
	return read.ok ? undefined : `${read.where} ${read.problem}`;
};

describe('readLayers', () => {
	it('fills in what a layer leaves out and keeps every setting inside its limits', () => {
		const read = readLayers([
			layer('colour', { top: 'red', bottom: '#ABCDEF' }),
			layer('clouds', { where: 'sideways', detail: 99, rise: -4 }, { name: '  Storm  ' })
		]);
		if (!read.ok) throw new Error(read.problem);
		const [colour, clouds] = read.layers;
		expect(colour).toEqual({
			kind: 'colour',
			name: 'Colour',
			params: { top: '#2b3f5e', bottom: '#abcdef', round: false }
		});
		expect(clouds.name).toBe('Storm');
		expect(clouds.params).toMatchObject({ where: 'all', detail: 6, rise: -1 });
	});

	it('carries nothing a layer has no setting for', () => {
		const read = readLayers([layer('colour', { code: 'run()' }, { shader: 'void main(){}' })]);
		expect(JSON.stringify(read)).not.toMatch(/run|main/);
	});

	it('refuses what it cannot draw, and says which layer', () => {
		expect(problem({})).toBe('layers must be a list');
		expect(problem([])).toBe('layers needs at least one layer');
		expect(problem([layer('colour'), layer('laser')])).toBe(
			'layers[1] is not a kind of layer this app draws'
		);
		expect(problem(Array(MAX_LAYERS + 1).fill(layer('colour')))).toMatch('10 layers at most');
	});

	it('takes a picture only when the file holds it', () => {
		expect(problem([layer('picture', {}, { picture: DOT })])).toBeUndefined();
		for (const picture of [undefined, 'https://example.org/a.png', 'data:image/svg+xml,<svg/>'])
			expect(problem([layer('picture', {}, { picture })])).toMatch(
				'needs a picture held in the file'
			);
	});

	it('keeps lightning to 12 a minute from one layer, for people who flashes make ill', () => {
		const read = readLayers([layer('lightning', { perMinute: 500 })]);
		expect(read.ok && read.layers[0].params.perMinute).toBe(12);
		expect(problem([layer('lightning'), layer('lightning')])).toMatch('1 of Lightning at most');
	});

	it('refuses more particles than a slow device can draw', () => {
		const many = layer('particles', { count: MAX_PARTICLES });
		expect(problem([many])).toBeUndefined();
		expect(problem([many, layer('particles')])).toMatch('12000 particles in all');
		expect(problem([layer('particles', { count: 12_000, size: 200, look: 'dot' })])).toMatch(
			'too big for how many'
		);
	});
});

describe('the settings of each kind of layer', () => {
	// A shader's settings are its author's own (below).
	it.each(LAYER_KINDS.filter((kind) => kind !== 'shader'))(
		'%s: every id once, every default inside its limits',
		(kind) => {
			const { params } = LAYERS[kind];
			expect(new Set(params.map((p) => p.id)).size).toBe(params.length);
			const read = readLayers([layer(kind, {}, { picture: DOT })]);
			expect(read.ok && read.layers[0].params).toEqual(
				Object.fromEntries(params.map((p) => [p.id, p.value]))
			);
			for (const p of params) if (p.when) expect(params.some((q) => q.id === p.when)).toBe(true);
		}
	);

	it('turns off a setting that goes with another choice', () => {
		const towards = LAYERS.particles.params.find((p) => p.id === 'towards')!;
		expect(paramOff(towards, { path: 'straight' })).toBe(false);
		expect(paramOff(towards, { path: 'drift' })).toBe(true);
	});
});

describe('layersMove', () => {
	const moves = (...layers: object[]) => {
		const read = readLayers(layers);
		return read.ok && layersMove(read.layers);
	};
	it('is false for a background that never changes, so it is drawn once', () => {
		expect(moves(layer('colour'), layer('clouds', { churn: 0 }), layer('grain'))).toBe(false);
		expect(moves(layer('colour'), layer('clouds', { churn: 0.1 }))).toBe(true);
		expect(moves(layer('clouds', { churn: 0, spin: 1 }))).toBe(false);
		expect(moves(layer('clouds', { churn: 0, spin: 1, spiral: true }))).toBe(true);
	});
});

describe('layersPlain', () => {
	const plain = (...layers: object[]) => {
		const read = readLayers(layers);
		return read.ok && layersPlain(read.layers);
	};
	it('is only still colours, glows and pictures', () => {
		const picture = layer('picture', { repeat: true }, { picture: DOT });
		expect(plain(layer('colour'), layer('glow'), picture)).toBe(true);
		expect(plain(layer('colour'), layer('glow', { pulse: 0.5 }))).toBe(false);
		expect(plain(layer('colour'), layer('grain'))).toBe(false);
		expect(plain(layer('colour'), layer('clouds', { churn: 0 }))).toBe(false);
	});
});

it('a background file of layers reads, and names the layer that is wrong', () => {
	const file = (layers: unknown) => ({ id: 'x', name: 'X', scene: { kind: 'layers', layers } });
	expect(readBackgroundFile(file([layer('colour')])).ok).toBe(true);
	expect(readBackgroundFile(file([layer('laser')]))).toMatchObject({
		ok: false,
		where: 'scene.layers[0]'
	});
});

describe('a shader layer', () => {
	const shader = (change: object = {}, params: object = {}) =>
		layer('shader', params, { shader: { ...FIRST_SHADER, ...change } });

	it('keeps its code and settings, each set within what its author allows', () => {
		const read = readLayers([shader({}, { size: 99, deep: 'red', other: 1 })]);
		if (!read.ok) throw new Error(read.problem);
		expect(read.layers[0]).toMatchObject({
			shader: FIRST_SHADER,
			params: { size: 8, deep: '#101a33', bright: '#4f86c6', speed: 0.08 }
		});
		expect(read.layers[0].params).not.toHaveProperty('other');
	});

	it('is refused when its code doesn’t pass, and kept while it is being written', () => {
		const broken = [shader({ code: 'vec4 draw(vec2 p, float t) {\n while (true) {} }' })];
		expect(problem(broken)).toMatch(/layers\[0\] has a shader .* Line 2: “while”/);
		expect(readLayers(broken, true).ok).toBe(true);
		expect(problem([layer('shader')])).toContain('needs its shader’s code');
	});

	it.each([
		[{ id: 'for', type: 'toggle' }, 'needs a name'],
		[{ id: 'a b', type: 'toggle' }, 'needs a name'],
		[{ id: 'a', type: 'code' }, 'must be a colour'],
		[{ id: 'a', type: 'range', min: 2, max: 1, step: 1 }, 'lowest and a highest'],
		[{ id: 'a', type: 'range', min: 0, max: 1e9, step: 1 }, 'lowest and a highest'],
		[{ id: 'a', type: 'range', min: 0, max: 1, step: 0 }, 'needs a step']
	])('refuses a setting that can’t be used', (setting, says) => {
		expect(problem([shader({ settings: [setting] })])).toContain(says);
	});

	it('shares the work allowed with the other shader of the background', () => {
		const code =
			'vec4 draw(vec2 p, float t) { float n = 0.0; for (int i = 0; i < 12; i++) { n += fbm(vec3(p, t), 4); } return vec4(n); }';
		expect(problem([shader({ code, settings: [] })])).toBeUndefined();
		expect(problem([shader({ code, settings: [] }), shader({ code, settings: [] })])).toContain(
			'too much work together'
		);
	});
});

describe('layers that show by day or at night (Trevor, 2026-12-31)', () => {
	const file = [
		{ kind: 'colour', name: 'Day', shows: 'day' },
		{ kind: 'colour', name: 'Night', shows: 'night' },
		{ kind: 'glow', name: 'Lamp', shows: 'dusk' }
	];

	it('keeps when a layer shows, and leaves out a time it does not know', () => {
		const read = readLayers(file);
		expect(read.ok && read.layers.map((l) => l.shows)).toEqual(['day', 'night', undefined]);
	});

	it('draws the ones for now, and those with no time always', () => {
		const read = readLayers(file);
		if (!read.ok) throw new Error(read.problem);
		const names = (night: boolean) => layersAt(read.layers, night).map((l) => l.name);
		expect(names(false)).toEqual(['Day', 'Lamp']);
		expect(names(true)).toEqual(['Night', 'Lamp']);
	});

	it('gives back the same list when nothing changes at night, so nothing is drawn again', () => {
		const layers = [layerFrom('colour'), layerFrom('glow')];
		expect(layersAt(layers, true)).toBe(layers);
	});
});
