import { describe, expect, it } from 'vitest';
import { diffLines, type Edit } from './line-diff.ts';

/** Both lists rebuilt from the edits, and how many lines changed. */
function replay(a: readonly string[], b: readonly string[], edits: Edit[]) {
	const before: string[] = [];
	const after: string[] = [];
	let steps = 0;
	for (const edit of edits) {
		if (edit.kind === 'same') {
			expect(a[edit.a]).toBe(b[edit.b]);
			before.push(a[edit.a]);
			after.push(b[edit.b]);
		} else {
			steps++;
			if (edit.kind === 'removed') before.push(a[edit.a]);
			else after.push(b[edit.b]);
		}
	}
	expect(before).toEqual(a);
	expect(after).toEqual(b);
	return steps;
}

/** The fewest changes, worked out the slow way. */
function fewest(a: readonly string[], b: readonly string[]): number {
	const same = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			same[i][j] =
				a[i] === b[j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
	return a.length + b.length - 2 * same[0][0];
}

describe('comparing two lists of lines', () => {
	it('finds the fewest changes, whatever the lists hold', () => {
		let seed = 7;
		const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		const list = () => Array.from({ length: next(14) }, () => 'abcd'[next(4)]);
		for (let i = 0; i < 500; i++) {
			const a = list();
			const b = list();
			expect(replay(a, b, diffLines(a, b)), `${a.join('')} ${b.join('')}`).toBe(fewest(a, b));
		}
	});

	it('takes a list apart whole when nothing is shared, however long', () => {
		const a = Array.from({ length: 9000 }, (_, i) => `a${i}`);
		const b = Array.from({ length: 9000 }, (_, i) => `b${i}`);
		expect(replay(a, b, diffLines(a, b))).toBe(18_000);
	});
});
