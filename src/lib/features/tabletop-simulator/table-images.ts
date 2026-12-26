/**
 * The pictures of an imported table's characters, copied small enough for a game to hold. A
 * game's file can't point at one square of somebody's sheet, and links to pictures on Steam stop
 * working when their maker removes them, so each is cut out and kept in the file.
 */
import type { TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';
import { SLOW_FETCH_TIMEOUT_MS, fetchWithTimeout } from '#lib/ui/fetch.ts';
import { fitting, written } from '#lib/ui/kept-picture.ts';

/** For all of them, in characters: a game must fit in an account's document (MAX_DOC_BYTES). */
const ROOM = 800_000;
const MOST = 24_000;
/** Smaller than this, a picture is no use, so the last ones go without. */
const LEAST = 3_000;
const SIDES = [320, 256, 192, 128, 96];

async function unpacked(url: string): Promise<ImageBitmap | undefined> {
	try {
		const answer = await fetchWithTimeout(url, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		return answer.ok ? await createImageBitmap(await answer.blob()) : undefined;
	} catch {
		// Gone, offline, or on a site that doesn't let another page read it.
		return undefined;
	}
}

function cut(sheet: ImageBitmap, { square }: TablePicture, side: number): HTMLCanvasElement {
	const { columns, rows, at } = square ?? { columns: 1, rows: 1, at: 0 };
	const width = sheet.width / columns;
	const height = sheet.height / rows;
	const scale = Math.min(1, side / Math.max(width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	const left = (at % columns) * width;
	const top = Math.floor(at / columns) * height;
	canvas
		.getContext('2d')!
		.drawImage(sheet, left, top, width, height, 0, 0, canvas.width, canvas.height);
	return canvas;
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
