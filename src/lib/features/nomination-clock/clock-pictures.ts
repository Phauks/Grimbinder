/** The pictures someone picks for a clock they make, shrunk to what a board needs. */
import type { StretchedPicture } from '#lib/core/nomination-clock/clock-file.ts';
import { drawnBox, handEnds } from '#lib/core/nomination-clock/hand-picture.ts';
import { drawn, fitting, keptPicture, written, type Kept } from '#lib/ui/kept-picture.ts';

/** With both sounds, they all fit in MAX_CLOCK_CHARS together. */
const FACE = { sides: [640, 448, 320], most: 280_000 };
const HAND = { sides: [1024, 640, 384], most: 200_000 };
const ENOUGH = { sides: [640, 448, 320], most: 240_000 };
const BEHIND = { sides: [640, 448, 320], most: 220_000 };
/** Each of a scene's four. */
const STAGE = { sides: [640, 448, 320], most: 250_000 };
const PLATE = { sides: [512, 384, 256], most: 80_000 };
const MARK = { sides: [192, 128, 96], most: 35_000 };

/** A clock's face from a picked picture: its middle, square. */
export const facePicture = (file: Blob) => keptPicture(file, FACE, true);
/** The face for enough votes, as `facePicture`. */
export const enoughPicture = (file: Blob) => keptPicture(file, ENOUGH, true);
/** One stage of a scene. */
export const stagePicture = (file: Blob) => keptPicture(file, STAGE);
export const behindPicture = (file: Blob) => keptPicture(file, BEHIND);
/** A mark for a player's seat. */
export const markPicture = (file: Blob) => keptPicture(file, MARK);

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
