/** The photographs dice are painted from (NOTICE.md), fetched once dice are first drawn. */
import type { DiceLook } from '#lib/core/open-table/dice-looks.ts';
import type { FacePicture } from '#lib/core/open-table/pieces.ts';
import marble from './dice-marble.webp';
import metal from './dice-metal.webp';
import resin from './dice-resin.webp';
import wood from './dice-wood.webp';
import type { DicePhotos } from './die-paint.ts';

const PHOTOS = { resin, marble, wood, metal, ivory: wood } satisfies Partial<
	Record<DiceLook, string>
>;

/** A picture once it has loaded. */
export async function loadedPicture(url: string): Promise<HTMLImageElement> {
	const image = new Image();
	// A graphics card takes none that its site keeps from other pages, as a link in a table file may.
	image.crossOrigin = 'anonymous';
	image.src = url;
	await image.decode();
	return image;
}

let photos: Promise<DicePhotos> | undefined;
/** One that doesn't load is left out, and its look is then painted without it. */
export const dicePhotos = (): Promise<DicePhotos> =>
	(photos ??= Promise.all(
		Object.entries(PHOTOS).map(async ([look, url]) => {
			try {
				return [[look, await loadedPicture(url)]];
			} catch {
				// Offline before it was first seen: asked for again the next time.
				photos = undefined;
				return [];
			}
		})
	).then((loaded) => Object.fromEntries(loaded.flat()) as DicePhotos));

/** One square of a sheet somebody brought to the table, the right way up. */
export async function facePicture(
	{ square, over }: FacePicture,
	path: string
): Promise<CanvasImageSource> {
	const sheet = await loadedPicture(path);
	const { columns, rows, at } = square ?? { columns: 1, rows: 1, at: 0 };
	const [width, height] = [sheet.naturalWidth / columns, sheet.naturalHeight / rows];
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 256;
	const pen = canvas.getContext('2d')!;
	if (over) {
		pen.translate(256, 256);
		pen.rotate(Math.PI);
	}
	const [x, y] = [(at % columns) * width, Math.floor(at / columns) * height];
	pen.drawImage(sheet, x, y, width, height, 0, 0, 256, 256);
	return canvas;
}
