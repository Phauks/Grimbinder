/** Runs work only `most` at a time, so what it holds fits in memory; the rest waits its turn. */
export function atMost(most: number): <T>(work: () => Promise<T>) => Promise<T> {
	const waiting: (() => void)[] = [];
	let running = 0;
	return async (work) => {
		if (running >= most) await new Promise<void>((resolve) => waiting.push(resolve));
		else running++;
		try {
			return await work();
		} finally {
			// The next one takes this one's place, so nobody slips in between.
			const go = waiting.shift();
			if (go) go();
			else running--;
		}
	};
}
