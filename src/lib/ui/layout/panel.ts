import { getContext, hasContext, setContext } from 'svelte';

const PANEL = Symbol('panel');

/** A `Panel` calls this, so the sections inside know they share its box. */
export function joinPanel(): void {
	setContext(PANEL, true);
}

/** Whether a section sits in a `Panel` already. */
export function inPanel(): boolean {
	return hasContext(PANEL) && getContext(PANEL) === true;
}
