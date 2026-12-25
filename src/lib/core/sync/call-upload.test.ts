import { describe, expect, it } from 'vitest';
import { peopleFor, uploadFor } from './call-upload.ts';

describe('the upload a call on your own computer takes', () => {
	it('is what the trial measured for 13 people', () => {
		expect(uploadFor(13, false)).toBeCloseTo(10.6, 1);
		expect(uploadFor(13, true)).toBeCloseTo(15.4, 1);
	});

	it('leaves some of the upload free', () => {
		expect(peopleFor(10.6, false)).toBeLessThan(13);
		expect(peopleFor(12.6, false)).toBe(13);
		expect(peopleFor(18.3, true)).toBe(13);
	});

	it('goes from nobody to a full room', () => {
		expect(peopleFor(0, false)).toBe(0);
		expect(peopleFor(1000, true)).toBe(25);
	});
});
