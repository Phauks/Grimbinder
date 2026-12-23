/** The pictures someone picks for a clock they make, shrunk to what a board needs. */
import type { StretchedPicture } from '#lib/core/nomination-clock/clock-file.ts';
import { drawnBox, handEnds } from '#lib/core/nomination-clock/hand-picture.ts';
import { unpackPicture } from '#lib/ui/picked-picture.ts';
import { dataUrl } from '#lib/ui/screenshot.ts';

/**
 * The longest side each is kept at, and the smaller ones tried while it is over `most` characters
 * (a browser that can't write WebP gives a larger PNG). With both sounds, they all fit in
 * MAX_CLOCK_CHARS together.
 */
const FACE = { sides: [640, 448, 320], most: 280_000 };
const HAND = { sides: [1024, 640, 384], most: 200_000 };
const ENOUGH = { sides: [640, 448, 320], most: 240_000 };
const BEHIND = { sides: [640, 448, 320], most: 220_000 };
/** Each of a scene's four. */
const STAGE = { sides: [640, 448, 320], most: 250_000 };
const PLATE = { sides: [512, 384, 256], most: 80_000 };
const MARK = { sides: [192, 128, 96], most: 35_000 };

interface Kept {
	sides: number[];
	most: number;
}

/** The picture on a canvas, at most `side` long; `square` cuts it to its middle. */
async function drawn(file: Blob, side: number, square = false): Promise<HTMLCanvasElement> {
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

async function written(canvas: HTMLCanvasElement): Promise<string> {
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, 'image/webp', 0.88)
	);
	if (!blob) throw new Error('Image could not be read');
	return dataUrl(blob);
}

/** The first of `sides` whose picture is small enough, or else the smallest. */
async function fitting<T extends { picture: string }>(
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

async function plain(file: Blob, kept: Kept, square: boolean): Promise<string> {
	const { picture } = await fitting(kept, async (side) => ({
		picture: await written(await drawn(file, side, square))
	}));
	return picture;
}

/** A clock's face from a picked picture: its middle, square. */
export const facePicture = (file: Blob) => plain(file, FACE, true);
/** The face for enough votes, as `facePicture`. */
export const enoughPicture = (file: Blob) => plain(file, ENOUGH, true);
/** One stage of a scene. */
export const stagePicture = (file: Blob) => plain(file, STAGE, false);
export const behindPicture = (file: Blob) => plain(file, BEHIND, false);
/** A mark for a player's seat. */
export const markPicture = (file: Blob) => plain(file, MARK, false);

/** A picked picture with no empty space round it, and where it may stretch. */
function stretched(file: Blob, kept: Kept): Promise<StretchedPicture> {
	return fitting(kept, async (side) => {
		const canvas = await drawn(file, side);
		const context = canvas.getContext('2d')!;
		const box = drawnBox(context.getImageData(0, 0, canvas.width, canvas.height));
		if (!box) throw new Error('Image is empty');
		const pixels = context.getImageData(box.x, box.y, box.width, box.height);
		canvas.width = box.width;
		canvas.height = box.height;
		context.putImageData(pixels, 0, 0);
		return { picture: await written(canvas), ...handEnds(pixels) };
	});
}

/** A clock's hand from a picked picture. */
export const handPicture = (file: Blob) => stretched(file, HAND);
/** The plate behind the nominated player's name. */
export const platePicture = (file: Blob) => stretched(file, PLATE);
