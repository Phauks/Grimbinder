/** A sheet of cards a Tabletop Simulator table names, loaded from its link and cut up. */
import {
	FETCHED_PICTURE_API,
	isFetchedForUs,
	type PictureWanted
} from '#lib/core/tabletop-simulator/fetched-pictures.ts';
import { SMALL_SIDE, seemsSolid, smallCopyLink } from '#lib/core/tabletop-simulator/small-copy.ts';
import type { SheetPart } from '#lib/core/tabletop-simulator/to-table.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { callForFile } from '#lib/features/account/account-api.ts';
import { SLOW_FETCH_TIMEOUT_MS, fetchWithTimeout } from '#lib/ui/fetch.ts';

/** Whether signing in would get the picture at one of these links. */
export const needsSignIn = (links: readonly string[]): boolean =>
	account.status !== 'signed-in' && links.some(isFetchedForUs);

/**
 * The picture at a link; none when it is gone, or on a site that keeps other pages from it and
 * that our server doesn't ask for us. A very large one may come as a smaller copy, large enough
 * for a table: `size` says whether it is a whole picture or a sheet of cards.
 */
export async function loadedPicture(
	link: string,
	size: keyof typeof SMALL_SIDE
): Promise<Blob | undefined> {
	try {
		if (isFetchedForUs(link)) {
			await account.checked();
			if (account.status !== 'signed-in') return undefined;
			const wanted: PictureWanted = { link };
			return await callForFile(FETCHED_PICTURE_API, wanted, SLOW_FETCH_TIMEOUT_MS);
		}
		const answer = await askFor(link);
		if (!answer.ok) return undefined;
		const small = smallCopyLink(link, SMALL_SIDE[size]);
		const bytes = Number(answer.headers.get('content-length'));
		if (!small || !answer.body || bytes < LARGE) return await answer.blob();
		return (
			(await theQuicker(answer, answer.body, bytes, small)) ?? (await (await askFor(link)).blob())
		);
	} catch {
		return undefined;
	}
}

const askFor = (link: string, signal?: AbortSignal): Promise<Response> =>
	fetchWithTimeout(link, {
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		signal
	});

/** From this many bytes a picture's small copy may come sooner than the picture itself. */
const LARGE = 1_500_000;
/** How long a large picture comes in before its speed is known. */
const TIMED_MS = 250;
/** One that is this near to done is left to it, as a small copy would come no sooner. */
const NEARLY_MS = 500;

/**
 * A large picture as made, or its small copy once that is ready first. None when the small copy
 * broke off after the picture was given up for it.
 */
async function theQuicker(
	{ headers }: Response,
	body: ReadableStream<Uint8Array<ArrayBuffer>>,
	bytes: number,
	smallLink: string
): Promise<Blob | undefined> {
	const reader = body.getReader();
	const asking = new AbortController();
	const chunks: Uint8Array<ArrayBuffer>[] = [];
	const from = performance.now();
	let small: Response | undefined;
	let got = 0;
	let asked = false;
	const askSmall = async () => {
		if (!(await seemsSolid(new Uint8Array(await new Blob(chunks).arrayBuffer())))) return;
		const answer = await askFor(smallLink, asking.signal);
		// Steam sends the picture as made when it can't make a copy.
		if (!answer.ok || Number(answer.headers.get('content-length')) >= bytes) asking.abort();
		else {
			small = answer;
			await reader.cancel();
		}
	};
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		got += value.length;
		const passed = performance.now() - from;
		if (asked || passed < TIMED_MS) continue;
		asked = true;
		if (((bytes - got) * passed) / got > NEARLY_MS) askSmall().catch(() => undefined);
	}
	if (small) return small.blob().catch(() => undefined);
	asking.abort();
	return new Blob(chunks, { type: headers.get('content-type') ?? '' });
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
