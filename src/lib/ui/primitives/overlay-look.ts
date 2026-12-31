import { getContext, setContext } from 'svelte';

/** What an element takes on to be drawn in another look's colours. */
export interface LookAttributes {
	style: string;
	'data-board-colours': true;
	'data-color-scheme': 'light' | 'dark';
}

/**
 * The colours of a list, menu or popover opened from a part of the screen that has its own look
 * (the game's sidebar is a paper page): it is portalled out of that part (portal-target.ts), so
 * it takes the look along here. A dialog or sheet covers the screen and is the app's own, so it
 * and everything opened from it start afresh.
 */
const KEY = Symbol('overlay-look');

/** Called by the part with its own look; with nothing by a dialog or sheet. */
export function setOverlayLook(look: () => LookAttributes | undefined = () => undefined): void {
	setContext(KEY, look);
}

/** Called by an overlay while it is set up: the attributes its box is given. */
export function useOverlayLook(): () => LookAttributes | undefined {
	return getContext<(() => LookAttributes | undefined) | undefined>(KEY) ?? (() => undefined);
}
