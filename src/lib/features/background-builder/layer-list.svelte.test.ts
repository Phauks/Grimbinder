import { describe, expect, it } from 'vitest';
import { layerFrom, MAX_LAYERS, MAX_PARTICLES } from '#lib/core/backgrounds/layers.ts';
import { LayerList } from './layer-list.svelte.ts';

const kinds = (list: LayerList) => list.layers.map((l) => l.kind);
const start = () => new LayerList([layerFrom('colour'), layerFrom('clouds'), layerFrom('grain')]);

describe('the layers being worked on', () => {
	it('starts on the top layer, and adds the next one over the chosen one', () => {
		const list = start();
		expect(list.chosen?.layer.kind).toBe('grain');
		list.choose(list.items[0].key);
		list.add('glow');
		expect(kinds(list)).toEqual(['colour', 'glow', 'clouds', 'grain']);
		expect(list.chosen?.layer.kind).toBe('glow');
	});

	it('moves the chosen layer, never past an end', () => {
		const list = start();
		expect(list.canMove(1)).toBe(false);
		list.move(1);
		list.move(-1);
		expect(kinds(list)).toEqual(['colour', 'grain', 'clouds']);
		list.move(-1);
		expect(list.canMove(-1)).toBe(false);
		expect(kinds(list)).toEqual(['grain', 'colour', 'clouds']);
	});

	it('copies and deletes the chosen layer, and keeps the last one', () => {
		const list = start();
		list.choose(list.items[1].key);
		list.change({ name: 'Mist' });
		list.copy();
		expect(list.layers.map((l) => l.name)).toEqual(['Colour', 'Mist', 'Mist', 'Grain']);
		list.remove();
		expect(list.chosen?.layer.name).toBe('Mist');
		list.remove();
		list.remove();
		list.remove();
		expect(list.items).toHaveLength(1);
	});

	it('hides a layer in the preview only', () => {
		const list = start();
		list.toggle(list.items[1].key);
		expect(list.shown.map((l) => l.kind)).toEqual(['colour', 'grain']);
		expect(list.layers).toHaveLength(3);
	});

	it('is full at the most of a kind, and at the most layers', () => {
		const list = start();
		expect(list.full('grain')).toBe(true);
		list.add('grain');
		expect(list.items).toHaveLength(3);
		for (const kind of ['clouds', 'clouds', 'clouds', 'glow', 'glow', 'glow', 'glow'] as const)
			list.add(kind);
		expect(list.items).toHaveLength(MAX_LAYERS);
		expect(list.full('particles')).toBe(true);
	});

	it('says when the particles are too many together', () => {
		const list = new LayerList([layerFrom('particles'), layerFrom('particles')]);
		expect(list.limit).toBeUndefined();
		for (const { key, layer } of list.items) {
			list.choose(key);
			list.change({ params: { ...layer.params, count: MAX_PARTICLES } });
		}
		expect(list.limit).toBe('particles');
	});
});
