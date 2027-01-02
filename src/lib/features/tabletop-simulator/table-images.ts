/**
 * The pictures of an imported table's characters, copied small enough for a game to hold. A
 * game's file can't point at one square of somebody's sheet, and links to pictures on Steam stop
 * working when their maker removes them, so each is cut out and kept in the file.
 */
import type { TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';
import { fitting, written } from '#lib/ui/kept-picture.ts';
import { cutOut, loadedPicture } from '#lib/features/open-table/sheet.ts';

/** For all of them, in characters: a game must fit in an account's document (MAX_DOC_BYTES). */
const ROOM = 800_000;
const MOST = 24_000;
/** Smaller than this, a picture is no use, so the last ones go without. */
const LEAST = 3_000;
const SIDES = [320, 256, 192, 128, 96];

async function unpacked(url: string): Promise<ImageBitmap | undefined> {
	const picture = await loadedPicture(url);
	return picture && createImageBitmap(picture).catch(() => undefined);
}

function cut(sheet: ImageBitmap, { square }: TablePicture, side: number): HTMLCanvasElement {
	const { columns, rows, at } = square ?? { columns: 1, rows: 1, at: 0 };
	const [column, row] = [at % columns, Math.floor(at / columns)];
	return cutOut(sheet, { columns, rows, column, row, across: 1, down: 1 }, side);
}

/**
 * Each picture as a `data:` address, by its key; one that couldn't be read is left out. One sheet
 * at a time, as an unpacked sheet can take a quarter of a gigabyte. `onDone` hears how many are
 * finished.
 */
export async function copiedPictures(
	pictures: readonly TablePicture[],
	onDone: (done: number) => void
): Promise<Map<string, string>> {
	const kept = pictures.slice(0, Math.floor(ROOM / LEAST));
	const most = Math.min(MOST, Math.floor(ROOM / Math.max(1, kept.length)));
	const images = new Map<string, string>();
	let done = pictures.length - kept.length;
	for (const [url, onSheet] of Map.groupBy(kept, (picture) => picture.url)) {
		const sheet = await unpacked(url);
		for (const picture of onSheet) {
			if (sheet) {
				const made = await fitting({ sides: SIDES, most }, async (side) => ({
					picture: await written(cut(sheet, picture, side), 0.8)
				}));
				if (made.picture.length <= most) images.set(picture.key, made.picture);
			}
			onDone(++done);
		}
		sheet?.close();
	}
	return images;
}
