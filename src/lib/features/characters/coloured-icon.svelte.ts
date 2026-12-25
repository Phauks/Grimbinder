/**
 * A character's picture in the colour its script gives it (core/data/image-colour.ts), made on
 * this device from the plain picture. Used by `iconUrl` for every icon in the app.
 */
import { SvelteMap } from 'svelte/reactivity';

/** Holds an icon's place while it is coloured, so nothing moves when it arrives. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const made = new SvelteMap<string, string>();
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on screen reads it
const making = new Map<string, Promise<void>>();

async function make(src: string, colour: string, strength: number): Promise<string> {
	try {
		const { colouredPicture, readPixels } = await import('./colour-pixels.ts');
		const pixels = await readPixels(src);
		return pixels ? colouredPicture(pixels, colour, strength) : src;
	} catch {
		return src;
	}
}

/**
 * The picture `src` in `colour`: nothing to see until it is made, the first time it is asked for.
 * One that can't be coloured shows as it is.
 */
export function colouredIcon(src: string, colour: string, strength = 1): string {
	const key = `${colour} ${strength} ${src}`;
	const ready = made.get(key);
	if (ready) return ready;
	if (!making.has(key)) {
		const work = make(src, colour, strength).then((picture) => {
			made.set(key, picture);
			making.delete(key);
		});
		making.set(key, work);
	}
	return BLANK;
}

/** Once every icon asked for so far has its colour: before a picture is taken of one. */
export async function iconsColoured(): Promise<void> {
	await Promise.all(making.values());
}
