import { getContext } from 'svelte';

/**
 * Settings drawn only to be read by a search (settings-index.svelte.ts): a row then leaves out
 * its control, which is nearly all there is to draw (Icons alone has 5,000 elements).
 */
const KEY = Symbol('names-only');

/** The context to mount a section in, so its rows are only their names. */
export const NAMES_ONLY: Map<unknown, unknown> = new Map([[KEY, true]]);

/** Called by a row while it is set up: whether only its name is wanted. */
export function namesOnly(): boolean {
	return getContext<boolean | undefined>(KEY) ?? false;
}
