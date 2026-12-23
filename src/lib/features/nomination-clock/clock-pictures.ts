/** The pictures someone picks for a clock they make, shrunk to what a board needs. */
import type { ClockHandPicture } from '#lib/core/nomination-clock/clock-file.ts';
import { drawnBox, handEnds } from '#lib/core/nomination-clock/hand-picture.ts';
import { unpackPicture } from '#lib/ui/picked-picture.ts';
import { dataUrl } from '#lib/ui/screenshot.ts';

/**
 * The longest side each is kept at, and the smaller ones tried while it is over `most` characters
 * (a browser that can't write WebP gives a larger PNG). Both fit in MAX_CLOCK_CHARS together.
 */
const FACE = { sides: [640, 448, 320], most: 280_000 };
const HAND = { sides: [1024, 640, 384], most: 200_000 };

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
	{ sides, most }: { sides: number[]; most: number },
	at: (side: number) => Promise<T>
): Promise<T> {
	let made: T | undefined;
	for (const side of sides) {
		made = await at(side);
		if (made.picture.length <= most) break;
	}
	return made!;
}

/** A clock's face from a picked picture: its middle, square. */
export async function facePicture(file: Blob): Promise<string> {
	const { picture } = await fitting(FACE, async (side) => ({
		picture: await written(await drawn(file, side, true))
	}));
	return picture;
}

/** A clock's hand from a picked picture: no empty space round it, and where it may stretch. */
export function handPicture(file: Blob): Promise<Omit<ClockHandPicture, 'width'>> {
	return fitting(HAND, async (side) => {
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
