/**
 * A picture picked from the device, shrunk to what it is kept for, as a `data:` address: a clock's
 * pictures (nomination-clock/clock-pictures.ts) and a character's icon (character-builder).
 */
import { unpackPicture } from '#lib/ui/picked-picture.ts';
import { dataUrl } from '#lib/ui/screenshot.ts';

/**
 * The longest side it is kept at, and the smaller ones tried while it is over `most` characters
 * (a browser that can't write WebP gives a larger PNG).
 */
export interface Kept {
	sides: number[];
	most: number;
	/** WebP's, 0 to 1. */
	quality?: number;
}

/** The picture on a canvas, at most `side` long; `square` cuts it to its middle. */
export async function drawn(file: Blob, side: number, square = false): Promise<HTMLCanvasElement> {
	const picture = await unpackPicture(file, side);
	const { width, height } = picture;
	const [w, h] = square ? [Math.min(width, height), Math.min(width, height)] : [width, height];
	const scale = Math.min(1, side / Math.max(w, h));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(w * scale));
	canvas.height = Math.max(1, Math.round(h * scale));
	canvas
		.getContext('2d')
		?.drawImage(
			picture.image,
			(width - w) / 2,
			(height - h) / 2,
			w,
			h,
			0,
			0,
			canvas.width,
			canvas.height
		);
	picture.close();
	return canvas;
}

export async function written(canvas: HTMLCanvasElement, quality = 0.88): Promise<string> {
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, 'image/webp', quality)
	);
	if (!blob) throw new Error('Image could not be read');
	return dataUrl(blob);
}

/** The first of `sides` whose picture is small enough, or else the smallest. */
export async function fitting<T extends { picture: string }>(
	{ sides, most }: Kept,
	at: (side: number) => Promise<T>
): Promise<T> {
	let made: T | undefined;
	for (const side of sides) {
		made = await at(side);
		if (made.picture.length <= most) break;
	}
	return made!;
}

/** The picture whole, or `square`, its middle. */
export async function keptPicture(file: Blob, kept: Kept, square = false): Promise<string> {
	const { picture } = await fitting(kept, async (side) => ({
		picture: await written(await drawn(file, side, square), kept.quality)
	}));
	return picture;
}
