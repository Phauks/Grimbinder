/**
 * Colouring a picture on this device: its pixels, and those pixels in one colour. Loaded when the
 * first coloured icon is shown (`coloured-icon.svelte.ts`), as few scripts have one, and by the
 * Character builder's Icon window, which shows each change as it is made.
 */
import { parseHex, recolour } from '#lib/core/art/recolour.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';

/** Sharp on the largest token (a character shown on a phone's whole screen is about this). */
const SIDE = 256;

async function loaded(src: string): Promise<HTMLImageElement> {
	const image = new Image();
	// Another site's picture can only be read where that site allows it. Asked for as a file, so
	// the service worker never answers with the unreadable copy it keeps for showing.
	const outside = /^https?:/i.test(src) && new URL(src).origin !== location.origin;
	const url = outside
		? URL.createObjectURL(
				await (
					await fetchWithTimeout(src, { credentials: 'omit', referrerPolicy: 'no-referrer' })
				).blob()
			)
		: src;
	try {
		image.src = url;
		await image.decode();
	} finally {
		if (outside) URL.revokeObjectURL(url);
	}
	return image;
}

/**
 * A picture's pixels, at most `side` long; undefined when it can't be loaded or read, or there is
 * nothing in it.
 */
export async function readPixels(src: string, side = SIDE): Promise<ImageData | undefined> {
	try {
		const image = await loaded(src);
		const width = image.naturalWidth || side;
		const height = image.naturalHeight || side;
		const scale = side / Math.max(width, height);
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(width * scale));
		canvas.height = Math.max(1, Math.round(height * scale));
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
		return pixels.data.some((value, i) => i % 4 === 3 && value > 0) ? pixels : undefined;
	} catch {
		return undefined;
	}
}

/** The pixels in one colour, as a picture's address; `pixels` stay as they are. */
export function colouredPicture(pixels: ImageData, colour: string, strength = 1): string {
	const copy = new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
	recolour(copy.data, parseHex(colour), strength);
	const canvas = document.createElement('canvas');
	canvas.width = copy.width;
	canvas.height = copy.height;
	canvas.getContext('2d')!.putImageData(copy, 0, 0);
	return canvas.toDataURL('image/png');
}
