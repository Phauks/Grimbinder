import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alphaFor, lookGap, modelFor } from './pace.ts';

describe('background blur', () => {
	it('looks for the person less often on a device that is slow at it', () => {
		expect(lookGap(10, false)).toBe(80);
		expect(lookGap(100, false)).toBe(200);
	});

	it('looks at every picture when a graphics chip finds the person quickly', () => {
		// A picture at 24 a second is 42 ms after the last.
		expect(lookGap(8, true)).toBeLessThan(42);
		expect(lookGap(100, true)).toBe(200);
	});

	it('has the model for each shape of picture', () => {
		for (const [width, height] of [
			[640, 480],
			[480, 640]
		]) {
			expect(existsSync(`static${modelFor(width, height)}`)).toBe(true);
		}
		expect(modelFor(640, 480)).not.toBe(modelFor(480, 640));
	});

	it('keeps the person opaque and the background clear', () => {
		expect([alphaFor(0), alphaFor(0.3), alphaFor(0.5), alphaFor(0.7), alphaFor(1)]).toEqual([
			0, 0, 128, 255, 255
		]);
	});

	// From 1.0 (and 0.10.3x) the library reports how it is used to Google. Before raising the
	// version, read its README's privacy notice: nothing about a call may leave the device.
	it('uses a version of the library that sends nothing to anyone', () => {
		const at = 'node_modules/@mediapipe/tasks-vision';
		for (const file of ['vision_bundle.mjs', 'wasm/vision_wasm_internal.js'])
			expect(readFileSync(`${at}/${file}`, 'utf8')).not.toMatch(/googleapis\.com\/v1|odml\.pa/);
	});
});
