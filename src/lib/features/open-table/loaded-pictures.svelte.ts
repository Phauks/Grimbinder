/**
 * Which of the table's pictures this device has, so a piece shows its words until its own is here
 * rather than nothing at all, and goes on showing them when it can't be had.
 */
import { SvelteSet } from 'svelte/reactivity';

const here = new SvelteSet<string>();
const asked = new Set<string>();

export const isLoaded = (path: string): boolean => here.has(path);

/** Fetches the picture, which the page then shows from what the browser keeps of it. */
export function loadPicture(path: string): void {
	if (asked.has(path)) return;
	asked.add(path);
	const image = new Image();
	image.onload = () => here.add(path);
	image.onerror = () => asked.delete(path);
	image.src = path;
}
