import { describe, expect, it } from 'vitest';
import { loudness } from './speaking.ts';

describe('loudness', () => {
	it('is 0 for silence and grows with the sound', () => {
		expect(loudness(new Float32Array(8))).toBe(0);
		expect(loudness(new Float32Array(8).fill(0.5))).toBeCloseTo(0.5);
		expect(loudness(new Float32Array([0.1, -0.1, 0.1, -0.1]))).toBeCloseTo(0.1);
	});
});
