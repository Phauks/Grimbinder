import { getContext, setContext } from 'svelte';

/**
 * Icon buttons that show their name beside the icon where there is room: a page's own bar on a
 * laptop (Trevor, 2026-12-28, picked "E"). The bar calls `nameButtons`; IconButton and Menu in
 * it then draw their name too, shown only while something round them has `data-names`
 * (fit-bar.ts sets it), so finding the room for them never redraws a button.
 */
const KEY = Symbol('named-buttons');

/** Called by the row whose buttons have room for their names. */
export function nameButtons(): void {
	setContext(KEY, true);
}

/** Called inside such a row by a part whose buttons stay icons (the search at the end of the bar). */
export function plainButtons(): void {
	setContext(KEY, false);
}

/** Called by a button while it is set up: whether it is in such a row. */
export function inNamedRow(): boolean {
	return getContext<boolean | undefined>(KEY) ?? false;
}
