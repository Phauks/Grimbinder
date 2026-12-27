/** Reading the files an admin chose for a post, and sending them (core/news/news.ts). */
import {
	ADMIN_NEWS_FILES_API,
	NEWS_PART_BYTES,
	type NewsFileType,
	type NewsUpload,
	type NewsUploadPart
} from '#lib/core/news/news.ts';
import { call, sendBytes } from '#lib/features/account/account-api.ts';
import { unpackPicture } from '#lib/ui/picked-picture.ts';

/** The longer side a post's picture is kept at. */
const PICTURE_SIDE = 1280;
/** A still from this far in, past an opening that fades from black. */
const STILL_AT = 0.1;
/** One part on a slow connection, about 0.25 Mbps. */
const PART_TIMEOUT_MS = 5 * 60_000;
const TRIES = 3;

function toJpeg(image: CanvasImageSource, width: number, height: number): Promise<Blob> {
	const scale = Math.min(1, PICTURE_SIDE / Math.max(width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(height * scale);
	canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Picture not made'))),
			'image/jpeg',
			0.85
		)
	);
}

export async function readPicture(file: Blob): Promise<Blob> {
	const picture = await unpackPicture(file, PICTURE_SIDE);
	try {
		return await toJpeg(picture.image, picture.width, picture.height);
	} finally {
		picture.close();
	}
}

/** The video's length and a still from it; throws when this browser can't play it. */
export async function readVideo(file: Blob): Promise<{ seconds: number; still: Blob }> {
	const url = URL.createObjectURL(file);
	const video = document.createElement('video');
	const next = (name: string) =>
		new Promise<void>((resolve, reject) => {
			video.addEventListener(name, () => resolve(), { once: true });
			video.addEventListener('error', () => reject(new Error('Video not read')), { once: true });
		});
	try {
		video.muted = true;
		video.playsInline = true;
		video.preload = 'auto';
		const ready = next('loadeddata');
		video.src = url;
		await ready;
		const there = next('seeked');
		video.currentTime = video.duration * STILL_AT;
		await there;
		return {
			seconds: video.duration,
			still: await toJpeg(video, video.videoWidth, video.videoHeight)
		};
	} finally {
		video.removeAttribute('src');
		video.load();
		URL.revokeObjectURL(url);
	}
}

/** Runs it again after a dropped connection, `TRIES` times in all. */
async function insist<T>(send: () => Promise<T>, signal: AbortSignal): Promise<T> {
	for (let i = 1; ; i++) {
		signal.throwIfAborted();
		try {
			return await send();
		} catch (error) {
			if (i >= TRIES) throw error;
			await new Promise((done) => setTimeout(done, i * 1000));
		}
	}
}

/** Sends a file part by part and answers with its name; `onSent` is told of each part's bytes. */
export async function uploadFile(
	type: NewsFileType,
	bytes: Blob,
	onSent: (bytes: number) => void,
	signal: AbortSignal
): Promise<string> {
	const { file, upload } = await call<NewsUpload>(ADMIN_NEWS_FILES_API, 'POST', { type });
	const path = `${ADMIN_NEWS_FILES_API}/${file}/${encodeURIComponent(upload)}`;
	const parts: NewsUploadPart[] = [];
	for (let from = 0; from < bytes.size; from += NEWS_PART_BYTES) {
		const part = bytes.slice(from, from + NEWS_PART_BYTES);
		const address = `${path}/${parts.length + 1}`;
		parts.push(
			await insist(() => sendBytes<NewsUploadPart>(address, part, PART_TIMEOUT_MS), signal)
		);
		onSent(part.size);
	}
	await call(path, 'POST', { parts });
	return file;
}
