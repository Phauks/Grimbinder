/** A picture someone puts on a side of their dice, shrunk to what a die needs. */
import type { SidePicture } from '#lib/core/dice-sets/dice-set-file.ts';
import { drawn, fitting, written } from '#lib/ui/kept-picture.ts';

/** Six of them fit in MAX_DICE_SET_CHARS several times over. */
const SIDE = { sides: [256, 192, 128], most: 40_000 };

/** Its middle, square: over the whole side, or cut into it when some of it is see-through. */
export const sidePicture = (file: Blob): Promise<SidePicture> =>
	fitting(SIDE, async (side) => {
		const canvas = await drawn(file, side, true);
		const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
		const clear = data.some((value, i) => i % 4 === 3 && value < 128);
		return { picture: await written(canvas), ...(!clear && { whole: true as const }) };
	});
