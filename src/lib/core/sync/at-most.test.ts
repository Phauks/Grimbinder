import { describe, expect, it } from 'vitest';
import { atMost } from './at-most.ts';

/** Starts `count` pieces of work, each ended by hand; says which have begun. */
function begin(run: ReturnType<typeof atMost>, count: number) {
	const begun: number[] = [];
	const ends: (() => void)[] = [];
	const all = Array.from({ length: count }, (_, at) =>
		run(() => {
			begun.push(at);
			return new Promise<number>((resolve) => (ends[at] = () => resolve(at)));
		})
	);
	return { begun, ends, all };
}
const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('work done a few at a time', () => {
	it('starts the next one as soon as there is room', async () => {
		const { begun, ends, all } = begin(atMost(2), 4);
		expect(begun).toEqual([0, 1]);
		ends[1]();
		await settled();
		expect(begun).toEqual([0, 1, 2]);
		ends[0]();
		await settled();
		expect(begun).toEqual([0, 1, 2, 3]);
		ends[2]();
		ends[3]();
		expect(await Promise.all(all)).toEqual([0, 1, 2, 3]);
	});

	it('goes on after one that fails', async () => {
		const run = atMost(1);
		const failed = run(() => Promise.reject(new Error('no')));
		const after = run(() => Promise.resolve('yes'));
		await expect(failed).rejects.toThrow('no');
		expect(await after).toBe('yes');
	});
});
