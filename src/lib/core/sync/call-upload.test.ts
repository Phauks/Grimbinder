import { describe, expect, it } from 'vitest';
import { hostDownloadFor, linesFor, peopleFor, shownNeed, uploadFor } from './call-upload.ts';

describe('the upload a call on your own computer takes', () => {
	it('is what the trial measured for 13 people', () => {
		expect(uploadFor(13, 480)).toBeCloseTo(10.6, 1);
		expect(uploadFor(13, 720)).toBeCloseTo(15.4, 1);
		expect(uploadFor(13, 1080)).toBeCloseTo(23.6, 1);
	});

	it('leaves some of the upload free', () => {
		expect(peopleFor(10.6, 480)).toBeLessThan(13);
		expect(peopleFor(12.6, 480)).toBe(13);
		expect(peopleFor(18.3, 720)).toBe(13);
	});

	it('goes from nobody to a full room', () => {
		expect(peopleFor(0, 480)).toBe(0);
		expect(peopleFor(1000, 1080)).toBe(25);
	});

	it('counts only those outside its network', () => {
		expect(uploadFor(13, 1080, 13)).toBe(0);
		expect(uploadFor(13, 1080, 9)).toBeCloseTo((uploadFor(13, 1080) * 4) / 13);
		expect(peopleFor(0, 1080, 5)).toBe(5);
	});
});

describe('the largest picture a computer has the upload for', () => {
	it('goes down as more people join', () => {
		expect([5, 13, 16].map((people) => linesFor(20, people))).toEqual([1080, 720, 480]);
	});

	it('is still sent when even the smallest is too much', () => {
		expect(linesFor(1, 13)).toBe(480);
	});

	it('is the largest for people in one house, however slow its internet', () => {
		expect(linesFor(1, 13, 13)).toBe(1080);
	});
});

describe('the download a call on your own computer takes', () => {
	it('is less than its upload, as each camera comes in once', () => {
		expect(hostDownloadFor(16, 480)).toBeCloseTo(5, 1);
		for (const lines of [480, 720, 1080] as const)
			expect(hostDownloadFor(16, lines)).toBeLessThan(uploadFor(16, lines));
	});
});

describe('a need as it is shown', () => {
	it('is never less than the need', () => {
		expect([0.1, 0.5, 0.88, 1.12, 3, 3.1, 17.98].map(shownNeed)).toEqual([
			0.5, 0.5, 1, 1.5, 3, 4, 18
		]);
	});
});
