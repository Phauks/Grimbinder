import { describe, expect, it } from 'vitest';
import { wavOf } from './wav.ts';

describe('wavOf', () => {
	it('writes a 16-bit mono WAV header and the samples', () => {
		const bytes = wavOf(Int16Array.from([0, 1, -1, 32767]), 16000);
		const view = new DataView(bytes.buffer);
		const text = (at: number) => String.fromCharCode(...bytes.slice(at, at + 4));
		expect(text(0)).toBe('RIFF');
		expect(text(8)).toBe('WAVE');
		expect(view.getUint32(24, true)).toBe(16000);
		expect(view.getUint16(22, true)).toBe(1);
		expect(view.getUint32(40, true)).toBe(8);
		expect(view.getInt16(48, true)).toBe(-1);
		expect(bytes.length).toBe(52);
	});
});
