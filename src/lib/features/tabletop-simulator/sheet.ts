/** A sheet of cards a Tabletop Simulator table names, loaded from its link and cut up. */
import {
	FETCHED_PICTURE_API,
	isFetchedForUs,
	type PictureWanted
} from '#lib/core/tabletop-simulator/fetched-pictures.ts';
import type { SheetPart } from '#lib/core/tabletop-simulator/to-table.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { callForFile } from '#lib/features/account/account-api.ts';
import { SLOW_FETCH_TIMEOUT_MS, fetchWithTimeout } from '#lib/ui/fetch.ts';

/** Whether signing in would get the picture at one of these links. */
export const needsSignIn = (links: readonly string[]): boolean =>
	account.status !== 'signed-in' && links.some(isFetchedForUs);

/**
 * The picture at a link; none when it is gone, or on a site that keeps other pages from it and
 * that our server doesn't ask for us.
 */
export async function loadedPicture(link: string): Promise<Blob | undefined> {
	try {
		if (isFetchedForUs(link)) {
			await account.checked();
			if (account.status !== 'signed-in') return undefined;
			const wanted: PictureWanted = { link };
			return await callForFile(FETCHED_PICTURE_API, wanted, SLOW_FETCH_TIMEOUT_MS);
		}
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
