/**
 * The fewest lines taken out and put in to turn one list into another (Myers 1986, in linear
 * space), for comparing two versions of a file.
 */

export type Edit =
	| { kind: 'same'; a: number; b: number }
	| { kind: 'removed'; a: number }
	| { kind: 'added'; b: number };

/** Past this many steps from both ends, a stretch counts as replaced whole. */
const MOST_STEPS = 4000;

type Snake = [x: number, y: number, u: number, v: number];

export function diffLines<T>(a: readonly T[], b: readonly T[]): Edit[] {
	const edits: Edit[] = [];
	const same = (x: number, y: number) => edits.push({ kind: 'same', a: x, b: y });
	const size = 2 * Math.min(MOST_STEPS, a.length + b.length) + 4;
	const forward = new Int32Array(size);
	const backward = new Int32Array(size);

	/** The run of same lines in the middle of a shortest way through; none when too far. */
	function middle(aFrom: number, aTo: number, bFrom: number, bTo: number): Snake | undefined {
		const n = aTo - aFrom;
		const m = bTo - bFrom;
		const delta = n - m;
		const odd = (delta & 1) === 1;
		const most = Math.min(Math.ceil((n + m) / 2), MOST_STEPS);
		const zero = most + 1;
		forward[zero + 1] = 0;
		backward[zero + 1] = 0;
		for (let d = 0; d <= most; d++) {
			for (let k = -d; k <= d; k += 2) {
				const down = k === -d || (k !== d && forward[zero + k - 1] < forward[zero + k + 1]);
				let x = down ? forward[zero + k + 1] : forward[zero + k - 1] + 1;
				const start = x;
				while (x < n && x - k < m && a[aFrom + x] === b[bFrom + x - k]) x++;
				forward[zero + k] = x;
				const other = delta - k;
				if (odd && Math.abs(other) <= d - 1 && x + backward[zero + other] >= n)
					return [start, start - k, x, x - k];
			}
			for (let k = -d; k <= d; k += 2) {
				const down = k === -d || (k !== d && backward[zero + k - 1] < backward[zero + k + 1]);
				let x = down ? backward[zero + k + 1] : backward[zero + k - 1] + 1;
				const start = x;
				while (x < n && x - k < m && a[aTo - 1 - x] === b[bTo - 1 - (x - k)]) x++;
				backward[zero + k] = x;
				const other = delta - k;
				if (!odd && Math.abs(other) <= d && x + forward[zero + other] >= n)
					return [n - x, m - (x - k), n - start, m - (start - k)];
			}
		}
	}

	function solve(aFrom: number, aTo: number, bFrom: number, bTo: number): void {
		while (aFrom < aTo && bFrom < bTo && a[aFrom] === b[bFrom]) same(aFrom++, bFrom++);
		let tail = 0;
		while (aFrom < aTo - tail && bFrom < bTo - tail && a[aTo - 1 - tail] === b[bTo - 1 - tail])
			tail++;
		const aEnd = aTo - tail;
		const bEnd = bTo - tail;
		const snake = aFrom < aEnd && bFrom < bEnd ? middle(aFrom, aEnd, bFrom, bEnd) : undefined;
		if (snake) {
			const [x, y, u, v] = snake;
			solve(aFrom, aFrom + x, bFrom, bFrom + y);
			for (let i = 0; i < u - x; i++) same(aFrom + x + i, bFrom + y + i);
			solve(aFrom + u, aEnd, bFrom + v, bEnd);
		} else {
			for (let i = aFrom; i < aEnd; i++) edits.push({ kind: 'removed', a: i });
			for (let i = bFrom; i < bEnd; i++) edits.push({ kind: 'added', b: i });
		}
		for (let i = 0; i < tail; i++) same(aEnd + i, bEnd + i);
	}

	solve(0, a.length, 0, b.length);
	return edits;
}
