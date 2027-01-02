/**
 * Which of the table's pictures this device has, so a piece shows its words until its own is here
 * rather than nothing at all, and goes on showing them when it can't be had.
 */
import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

/** Whether each picture asked for is here, by its path. */
const pictures = new SvelteMap<string, boolean>();

export const isLoaded = (path: string): boolean => pictures.get(path) === true;

/** Fetches the picture, which the page then shows from what the browser keeps of it. */
export function loadPicture(path: string): void {
	if (untrack(() => pictures.has(path))) return;
	pictures.set(path, false);
	const image = new Image();
	image.onload = () => pictures.set(path, true);
	// Asked for again by the next piece that shows it.
	image.onerror = () => pictures.delete(path);
	image.src = path;
}
