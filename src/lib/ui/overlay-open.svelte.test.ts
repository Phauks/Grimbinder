import { flushSync } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { isBehindOverlay, watchOverlays } from './overlay-open.svelte.ts';

afterEach(() => document.body.replaceChildren());

it('is behind an open dialog or sheet, unless it is in one or in another window', async () => {
	document.body.innerHTML = `<i id="board"></i>
		<div data-scope="dialog" data-part="backdrop" data-state="closed"></div>
		<div data-scope="dialog" data-part="content"><i id="inside"></i></div>`;
	const [board, inside] = ['board', 'inside'].map((id) => document.getElementById(id)!);
	const elsewhere = document.implementation.createHTMLDocument().createElement('i');
	let behind: boolean[] = [];
	const stop = $effect.root(() => {
		$effect(watchOverlays);
		$effect(() => void (behind = [board, inside, elsewhere].map(isBehindOverlay)));
	});
	flushSync();
	expect(behind).toEqual([false, false, false]);
	document.querySelector('[data-part=backdrop]')!.setAttribute('data-state', 'open');
	await expect.poll(() => behind).toEqual([true, false, false]);
	document.querySelector('[data-part=backdrop]')!.setAttribute('data-state', 'closed');
	await expect.poll(() => behind).toEqual([false, false, false]);
	stop();
});
