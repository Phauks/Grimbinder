import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { LazyView, soon } from './lazy-view.svelte.ts';

describe('LazyView', () => {
	it('is undefined while it downloads, once, then there for whoever reads it', async () => {
		let loads = 0;
		const view = new LazyView(async () => ({ default: `view ${++loads}` }));
		const seen: (string | undefined)[] = [];
		const stop = $effect.root(() => {
			$effect(() => void seen.push(view.current));
		});
		flushSync();
		expect(view.current).toBeUndefined();
		await view.fetch();
		flushSync();
		expect(seen).toEqual([undefined, 'view 1']);
		await view.fetch();
		expect(loads).toBe(1);
		stop();
	});

	it('tries again after a download that failed', async () => {
		let loads = 0;
		const view = new LazyView(async () => {
			if (++loads === 1) throw new Error('offline');
			return { default: 'view' };
		});
		await expect(view.fetch()).rejects.toThrow('offline');
		await view.fetch();
		expect(view.current).toBe('view');
	});

	it('downloads ahead once the screen is idle, and says nothing when that fails', async () => {
		const view = new LazyView(async () => ({ default: 'view' }));
		const failing = new LazyView<string>(() => Promise.reject(new Error('offline')));
		soon(view, failing);
		await expect.poll(() => view.current).toBe('view');
	});
});
