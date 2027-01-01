import { describe, expect, it } from 'vitest';
import { drawWreath, LAUREL_COLOURS, type Wreath } from './laurel.ts';
import { laurelCode, laurelFile, readLaurelFile, type LaurelFile } from './laurel-file.ts';
import {
	drawLaurelLayers,
	hasDrawnShape,
	LAUREL_LAYER_KINDS,
	LAUREL_LAYERS,
	laurelLayer,
	layerOfWreath,
	layersCode,
	layersOfCode,
	MAX_LAUREL_CODE,
	MAX_LAUREL_LAYERS,
	type LaurelDrawing
} from './laurel-layers.ts';
import { PIECES, type PieceId } from './pieces.ts';
import { frameById, frameOf, laurelForm, parseFrameId } from './frames.ts';
import wreaths from './laurels.fixture.json';
import fixtures from './layered-laurels.fixture.json';

// Trevor (2027-01-01): "I think laurels should be more generalized so they can be more unique",
// and picked "Layers and your own shapes" (plan M245).

function read(file: unknown): LaurelFile & LaurelDrawing {
	const found = readLaurelFile(file);
	if (!found.ok || 'wreath' in found.laurel) throw new Error(JSON.stringify(found));
	return found.laurel;
}
const fixture = (id: string) => fixtures.find((f) => f.id === id)!;
const drawn = (file: unknown) => drawLaurelLayers(read(file), LAUREL_COLOURS.gold);

describe('layered laurels', () => {
	it.each(fixtures.map((f) => [f.id, f] as const))('reads and draws %s', (_, file) => {
		const laurel = read(file);
		// The file it writes is the same laurel again.
		expect(read(laurelFile(laurel))).toEqual(laurel);
		const shapes = drawn(file);
		expect(shapes.length).toBeGreaterThan(0);
		for (const shape of shapes) {
			expect(shape.shape).toBe('path');
			if (shape.shape === 'path') expect(shape.d).toMatch(/^M[-MLCQAaZ\d. ]+$/);
		}
	});

	it.each(fixtures.map((f) => [f.id, f] as const))('a frame’s id carries all of %s', (_, file) => {
		const laurel = read(file);
		const code = laurelCode(laurel);
		expect(code).not.toMatch(/[-~]/);
		expect(code.length).toBeLessThan(400);
		const back = layersOfCode(code)!;
		const gold = LAUREL_COLOURS.gold;
		expect(drawLaurelLayers(back, gold)).toEqual(drawLaurelLayers(laurel, gold));
		const id = `${code}-silver~m_turn_24____`;
		expect(parseFrameId(id)).toBe(id);
		expect(frameById(id)).toMatchObject({ colour: 'silver', clipped: true, faceRadius: 35 });
		expect(frameOf(laurelForm(laurel)).name).toBe(laurel.name);
	});

	it('takes the color its player picks, but for the layers with their own', () => {
		const paints = (colour: 'gold' | 'silver') =>
			drawLaurelLayers(read(fixture('crowned')), LAUREL_COLOURS[colour]).map(
				(s) => s.fill ?? s.stroke
			);
		const [gold, silver] = [paints('gold'), paints('silver')];
		expect(gold).not.toEqual(silver);
		expect(gold.filter((paint) => paint?.includes('#b3263a'))).toEqual(
			silver.filter((paint) => paint?.includes('#b3263a'))
		);
		expect(gold).toContain('#b3263a');
	});

	it('draws every one of its shapes, on a ring and by itself', () => {
		for (const shape of Object.keys(PIECES) as PieceId[]) {
			for (const kind of ['ring', 'piece'] as const) {
				const file = { ...fixture('moons'), layers: [{ kind, shape }] };
				expect(drawn(file).length, shape).toBeGreaterThan(0);
			}
		}
	});

	it('makes both sides alike, and one by itself once', () => {
		const layer = (params: object) => ({
			...fixture('moons'),
			layers: [
				{ kind: 'ring', shape: 'ray', params: { count: 5, from: 20, length: 100, ...params } }
			]
		});
		const moves = (file: unknown) => {
			const [full] = drawn(file);
			return full.shape === 'path' ? full.d.match(/M/g)?.length : 0;
		};
		expect(moves(layer({}))).toBe(5);
		expect(moves(layer({ mirror: true }))).toBe(10);
	});

	it.each(wreaths.map((f) => [f.id, f.wreath as Wreath] as const))(
		'draws %s, a wreath by itself, the same as a layer',
		(_, wreath) => {
			const gold = LAUREL_COLOURS.gold;
			expect(drawLaurelLayers({ layers: [layerOfWreath(wreath)], shapes: {} }, gold)).toEqual(
				drawWreath(wreath, gold)
			);
		}
	);

	it('keeps settings inside their limits and leaves out what it has no name for', () => {
		const laurel = read({
			...fixture('moons'),
			layers: [
				{
					kind: 'ring',
					shape: 'star',
					name: ` ${'x'.repeat(60)}`,
					script: 'alert(1)',
					params: { count: 9000, size: 'big', colour: 'url(#x)', onload: 'x' }
				}
			]
		});
		const [layer] = laurel.layers;
		expect(layer.params).toMatchObject({ count: 60, size: 14, colour: '#c9a24b' });
		expect(layer.params).not.toHaveProperty('onload');
		expect(layer).not.toHaveProperty('script');
		expect(layer.name).toHaveLength(40);
	});

	it('says what is wrong with a file', () => {
		const kites = fixture('kites');
		const problem = (change: object) => {
			const found = readLaurelFile({ ...kites, ...change });
			return found.ok ? undefined : [found.problem, found.where];
		};
		expect(problem({ layers: [] })).toEqual(['no-layers', 'layers']);
		expect(problem({ layers: [{ kind: 'picture' }] })).toEqual(['bad-layer', 'layers[0]']);
		expect(problem({ shapes: undefined })).toEqual(['bad-layer', 'layers[1]']);
		expect(problem({ layers: Array(MAX_LAUREL_LAYERS + 1).fill({ kind: 'band' }) })).toEqual([
			'bad-layer',
			'layers'
		]);
		expect(problem({ shapes: { 'my-kite': '<svg>' } })).toEqual(['bad-shape', 'shapes.my-kite']);
		// A drawn shape can't pass for one of the app's.
		expect(problem({ shapes: { star: 'M0 0L9 9' } })).toEqual(['bad-shape', 'shapes.star']);
		const busy = { kind: 'ring', shape: 'my-kite', params: { count: 60, mirror: true } };
		expect(problem({ layers: Array(10).fill(busy) })).toEqual(['too-much', 'layers']);
		const long = `M0 0${Array.from({ length: 390 }, (_, i) => `C${i} 1 2 ${i} 5 ${i * 2}`).join('')}`;
		const both = { a: long, b: long };
		const pieces = [
			{ kind: 'piece', shape: 'a' },
			{ kind: 'piece', shape: 'b' }
		];
		expect(problem({ layers: pieces, shapes: both })).toEqual(['too-much', 'layers']);
	});

	it('reads only the codes it writes itself', () => {
		const code = layersCode(read(fixture('kites')));
		expect(layersOfCode(code)).toBeDefined();
		expect(hasDrawnShape(code)).toBe(true);
		expect(hasDrawnShape(layersCode(read(fixture('crowned'))))).toBe(false);
		for (const wrong of [
			'l;',
			'l;x',
			'l;b_plain',
			'l;b__39',
			'l;b__35_',
			'l;b__35.0',
			'l;b__999',
			'l;p',
			'l;pnothing',
			'l;p0',
			'l;ptoString',
			`${code};`,
			`${code};#M100`,
			`${code}<script>`,
			`l;b;#M100L1ff`,
			`l;b${';b'.repeat(MAX_LAUREL_LAYERS)}`,
			`l;${'b'.repeat(MAX_LAUREL_CODE)}`
		])
			expect(layersOfCode(wrong), wrong).toBeUndefined();
		expect(layersOfCode('l;b__35')).toBeDefined();
	});

	it('never changes a start value, or laurels people wear would change', () => {
		expect(
			Object.fromEntries(
				LAUREL_LAYER_KINDS.map((kind) => [
					kind,
					LAUREL_LAYERS[kind].params.map((p) => `${p.id} ${String(p.value)}`).join(', ')
				])
			)
		).toMatchInlineSnapshot(`
			{
			  "band": "look plain, radius 39, width 4, count 44, from 0, length 360, own false, colour #c9a24b",
			  "piece": "at 0, radius 40, size 20, turn 0, upright false, flip false, own false, colour #c9a24b",
			  "ring": "count 14, radius 42, size 14, every 0, other 0.7, grow 1, turn 0, upright false, flip false, from 0, length 360, mirror false, uneven 0, own false, colour #c9a24b",
			  "wreath": "shape laurel, pattern stagger, nodes 16, length 9, width 0.34, outerAngle 30, innerAngle 26, innerScale 0.8, stemRadius 43.4, stemWidth 1.3, ink 1.3, wave 0, jitter 0, thorns false, every 0, berry 1.9, berryOut 1.5, berryLight false, own false, colour #c9a24b",
			}
		`);
		expect(layersCode({ layers: LAUREL_LAYER_KINDS.map((k) => laurelLayer(k)), shapes: {} })).toBe(
			'l;b;rstar;pstar;w'
		);
	});
});
