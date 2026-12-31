/**
 * A script's own pictures, made ready for the room's other devices (Trevor, 2026-12-31: "should
 * have parity, all users should get same files"). Those take only small PNG, JPEG and WebP
 * pictures from another person's file (security review W3, `isSafeDataPicture`), so an SVG or a
 * large picture is drawn here, on the Storyteller's device, and goes to them as a plain picture.
 */
import { isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import type { Script } from '#lib/core/data/index.ts';
import { written } from '#lib/ui/kept-picture.ts';

/** Sharp at the largest a character is shown, on a screen with three pixels to one. */
const CHARACTER_SIDE = 192;
/** A logo or a background fills far more of the screen. */
const META_SIDE = 1024;
/** How many are drawn at once, so a script of hundreds doesn't fill the device's memory. */
const AT_ONCE = 8;

type Pictures = string | string[] | undefined;

const toRedraw = (picture: string) => picture.startsWith('data:') && !isSafeDataPicture(picture);

/** Each picture `script` holds that other devices wouldn't show, with the side it is drawn at. */
function unsafePictures(script: Script): Map<string, number> {
	const found = new Map<string, number>();
	const add = (value: Pictures, side: number) => {
		for (const picture of [value ?? []].flat()) if (toRedraw(picture)) found.set(picture, side);
	};
	for (const entry of script.entries)
		if (entry.kind === 'custom') add(entry.character.image, CHARACTER_SIDE);
	add(script.meta?.logo, META_SIDE);
	add(script.meta?.background, META_SIDE);
	return found;
}

/** Whether `script` holds pictures other devices wouldn't show as they are. */
export const needsRedrawing = (script: Script): boolean => unsafePictures(script).size > 0;

/** The picture on a canvas, at most `side` long. `createImageBitmap` can't read an SVG. */
async function drawn(picture: string, side: number): Promise<HTMLCanvasElement> {
	const img = new Image();
	img.src = picture;
	await img.decode();
	// An SVG that names no size has none in some browsers.
	const [w, h] = [img.naturalWidth || side, img.naturalHeight || side];
	const scale = Math.min(1, side / Math.max(w, h));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(w * scale));
	canvas.height = Math.max(1, Math.round(h * scale));
	canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
	return canvas;
}

/** One picture as a WebP, or as it was when it can't be drawn: other devices leave it out. */
async function redraw(picture: string, side: number): Promise<string> {
	try {
		const canvas = await drawn(picture, side);
		// Drawings in flat colours are far smaller kept exactly; photos and paintings are not.
		const [exact, close] = [await written(canvas, 1), await written(canvas, 0.85)];
		return exact.length < close.length ? exact : close;
	} catch {
		return picture;
	}
}

/** `script` with each such picture drawn as a plain one. */
export async function redrawn(script: Script): Promise<Script> {
	const waiting = [...unsafePictures(script)];
	const done = new Map<string, string>();
	const work = async () => {
		for (let next = waiting.pop(); next; next = waiting.pop())
			done.set(next[0], await redraw(...next));
	};
	await Promise.all(Array.from({ length: AT_ONCE }, work));
	const swap = <T extends Pictures>(value: T): T =>
		(Array.isArray(value)
			? value.map((p) => done.get(p) ?? p)
			: value && (done.get(value) ?? value)) as T;
	const { meta } = script;
	return {
		...script,
		...(meta && {
			meta: {
				...meta,
				...(meta.logo && { logo: swap(meta.logo) }),
				...(meta.background && { background: swap(meta.background) })
			}
		}),
		entries: script.entries.map((entry) =>
			entry.kind === 'custom' && entry.character.image
				? {
						...entry,
						character: { ...entry.character, image: swap(entry.character.image) }
					}
				: entry
		)
	};
}
