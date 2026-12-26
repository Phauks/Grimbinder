/** A sheet of cards a Tabletop Simulator table names, loaded from its link and cut up. */
import type { SheetPart } from '#lib/core/tabletop-simulator/to-table.ts';
import { SLOW_FETCH_TIMEOUT_MS, fetchWithTimeout } from '#lib/ui/fetch.ts';

/** The picture at a link; none when it is gone, or on a site that keeps other pages from it. */
export async function loadedPicture(link: string): Promise<Blob | undefined> {
	try {
		const answer = await fetchWithTimeout(link, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		return answer.ok ? await answer.blob() : undefined;
	} catch {
		return undefined;
	}
}

/** Some squares of a sheet on a canvas, at most `side` long. */
export function cutOut(
	sheet: ImageBitmap,
	{ columns, rows, column, row, across, down }: SheetPart,
	side: number
): HTMLCanvasElement {
	const [width, height] = [sheet.width / columns, sheet.height / rows];
	const scale = Math.min(1, side / Math.max(width * across, height * down));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * across * scale));
	canvas.height = Math.max(1, Math.round(height * down * scale));
	canvas
		.getContext('2d')!
		.drawImage(
			sheet,
			column * width,
			row * height,
			width * across,
			height * down,
			0,
			0,
			canvas.width,
			canvas.height
		);
	return canvas;
}
