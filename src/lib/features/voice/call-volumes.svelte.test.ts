import { beforeEach, describe, expect, it } from 'vitest';
import { CallVolumes, LOUDEST } from './call-volumes.svelte.ts';

const KEY = 'grim-games:call-volumes:v1';
beforeEach(() => localStorage.removeItem(KEY));

describe('each person’s volume on this device', () => {
	it('is as they send it until set, within what the list offers', () => {
		const volumes = new CallVolumes('ABCD');
		expect(volumes.of('dana')).toBe(1);
		volumes.set('dana', 0.35);
		volumes.set('kim', 9);
		volumes.set('lee', -1);
		expect([volumes.of('dana'), volumes.of('kim'), volumes.of('lee')]).toEqual([0.35, LOUDEST, 0]);
	});

	it('is kept for the room it was set in, and no other', () => {
		new CallVolumes('ABCD').set('storyteller', 0.5);
		expect(new CallVolumes('ABCD').of('storyteller')).toBe(0.5);
		expect(new CallVolumes('WXYZ').of('storyteller')).toBe(1);
	});

	it('reads damaged storage as nothing set', () => {
		localStorage.setItem(KEY, '{"room":"ABCD","volumes":{"dana":"loud","kim":0.5}}');
		const volumes = new CallVolumes('ABCD');
		expect([volumes.of('dana'), volumes.of('kim')]).toEqual([1, 0.5]);
		localStorage.setItem(KEY, '[]');
		expect(new CallVolumes('ABCD').of('kim')).toBe(1);
	});
});
