import {
	PICTURE_ASK_API,
	PICTURE_CHECK_API,
	PICTURE_LINK_API,
	readPictureAnswer,
	reportPicturePath,
	type PictureDecision,
	type PictureLink,
	type PictureLinkAnswer,
	type PictureState,
	type PictureVerdict
} from '#lib/core/protocol/pictures/picture-check.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

async function send(path: string, picture: Blob): Promise<PictureState> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { 'Content-Type': picture.type },
		body: picture
	});
	const state = response.ok ? readPictureAnswer(await response.json()) : undefined;
	if (!state) throw new Error(`HTTP ${response.status}`);
	return state;
}

/** Whether others may see a picture. */
export const checkPicture = (picture: Blob) => send(PICTURE_CHECK_API, picture);

/** Asks an admin about a picture that didn't pass; what holds of it now. */
export const askAboutPicture = (picture: Blob) => send(PICTURE_ASK_API, picture);

/** An admin's answer to a report that asks about a picture. */
export async function decidePicture(report: number, decision: PictureVerdict): Promise<void> {
	const response = await fetchWithTimeout(reportPicturePath(report), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ decision } satisfies PictureDecision)
	});
	if (!response.ok) throw new Error(await response.text());
}

/**
 * For an admin: hides a picture of a Tabletop Simulator table by its link, and the report to
 * decide about it in; undefined when no picture is there any more.
 */
export async function openPictureLink(link: string): Promise<number | undefined> {
	const response = await fetchWithTimeout(PICTURE_LINK_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ link } satisfies PictureLink)
	});
	if (!response.ok) throw new Error(await response.text());
	return ((await response.json()) as PictureLinkAnswer).report;
}
