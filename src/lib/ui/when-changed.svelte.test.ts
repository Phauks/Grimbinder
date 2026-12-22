import { flushSync } from 'svelte';
import { expect, it } from 'vitest';
import { whenChanged } from './when-changed.svelte.ts';

it('runs at the start and when the value changes, not when only its table is a new one', () => {
	let table = $state.raw({ phase: 'vote', voted: 0 });
	let runs = 0;
	const stop = $effect.root(() => {
		whenChanged(
			() => table.phase,
			() => (runs += 1)
		);
	});
	flushSync();
	expect(runs).toBe(1);
	table = { phase: 'vote', voted: 1 };
	flushSync();
	expect(runs).toBe(1);
	table = { phase: 'done', voted: 2 };
	flushSync();
	expect(runs).toBe(2);
	stop();
});
