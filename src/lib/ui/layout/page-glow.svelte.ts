import { onDestroy } from 'svelte';

let pages = $state(0);

/** Whether a page is open, and so the lights behind it (PageGlow, drawn by the root layout). */
export const pageGlow = {
	get shown(): boolean {
		return pages > 0;
	}
};

/** Called by each `Page` while it is set up. */
export function showPageGlow(): void {
	pages += 1;
	onDestroy(() => (pages -= 1));
}
