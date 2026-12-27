/**
 * The videos, pictures and captions of the News posts, in the BUILD_FILES bucket under
 * `news/file/`. A video is larger than one request may be
 * (developers.cloudflare.com/workers/platform/limits/#request-limits), so every file is sent in
 * parts, which R2 puts together (developers.cloudflare.com/r2/objects/multipart-objects/).
 */
import {
	isNewsFileType,
	MAX_NEWS_PARTS,
	NEWS_FILE_TYPES,
	NEWS_PART_BYTES,
	newsFileType,
	type NewsUpload,
	type NewsUploadPart
} from '../../src/lib/core/news/news.ts';
import { text } from '../http.ts';

const keyOf = (file: string) => `news/file/${file}`;

export async function startUpload(
	bucket: R2Bucket,
	type: unknown
): Promise<NewsUpload | undefined> {
	if (!isNewsFileType(type)) return undefined;
	const file = `${crypto.randomUUID().replaceAll('-', '')}.${type}`;
	const { uploadId } = await bucket.createMultipartUpload(keyOf(file), {
		httpMetadata: { contentType: NEWS_FILE_TYPES[type] }
	});
	return { file, upload: uploadId };
}

/** One part, numbered from 1; undefined when it is empty or too large, or its upload is gone. */
export async function putPart(
	bucket: R2Bucket,
	{ file, upload }: NewsUpload,
	part: number,
	bytes: ArrayBuffer
): Promise<NewsUploadPart | undefined> {
	if (!newsFileType(file) || !(part >= 1 && part <= MAX_NEWS_PARTS)) return undefined;
	if (!bytes.byteLength || bytes.byteLength > NEWS_PART_BYTES) return undefined;
	const { partNumber, etag } = await bucket
		.resumeMultipartUpload(keyOf(file), upload)
		.uploadPart(part, bytes);
	return { partNumber, etag };
}

const isPart = (value: unknown): value is NewsUploadPart => {
	const { partNumber, etag } = (value ?? {}) as Partial<NewsUploadPart>;
	return Number.isSafeInteger(partNumber) && typeof etag === 'string';
};

/** Puts the parts together; false when they aren't an upload's. */
export async function finishUpload(
	bucket: R2Bucket,
	{ file, upload }: NewsUpload,
	parts: unknown
): Promise<boolean> {
	if (!newsFileType(file) || !Array.isArray(parts) || !parts.length || !parts.every(isPart))
		return false;
	await bucket.resumeMultipartUpload(keyOf(file), upload).complete(parts);
	return true;
}

export async function dropFiles(bucket: R2Bucket, files: readonly string[]): Promise<void> {
	if (files.length) await bucket.delete(files.map(keyOf));
}

/** The first and last byte a `Range` header asks for, or undefined for the whole file. */
export function askedRange(
	header: string | null,
	size: number
): { from: number; to: number } | 'none' | undefined {
	// Several ranges at once may be answered with the whole file (RFC 9110, 14.2).
	const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
	if (!first && !last) return undefined;
	const from = first ? Number(first) : Math.max(0, size - Number(last));
	const to = first && last ? Math.min(Number(last), size - 1) : size - 1;
	if (first && last && Number(last) < from) return undefined;
	return from >= size || from > to ? 'none' : { from, to };
}

/**
 * The file, or the stretch of it a `Range` asks for: a video plays while it arrives and can be
 * moved through only when the server answers with stretches, and Safari plays none otherwise
 * (developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/CreatingVideoforSafarioniPhone/CreatingVideoforSafarioniPhone.html).
 */
export async function giveNewsFile(
	request: Request,
	bucket: R2Bucket | undefined,
	file: string
): Promise<Response> {
	if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);
	const type = newsFileType(file);
	const about = type && (await bucket?.head(keyOf(file)));
	if (!type || !about || !bucket) return text('Not found', 404);
	const { size, httpEtag } = about;
	const headers = {
		'Content-Type': NEWS_FILE_TYPES[type],
		'Accept-Ranges': 'bytes',
		ETag: httpEtag,
		// Its name is its own for good: another video is another file.
		'Cache-Control': 'public, max-age=31536000, immutable'
	};
	const asked = askedRange(request.headers.get('Range'), size);
	if (asked === 'none')
		return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
	const { from, to } = asked ?? { from: 0, to: size - 1 };
	const length = to - from + 1;
	const object =
		request.method === 'HEAD'
			? null
			: await bucket.get(keyOf(file), { range: { offset: from, length } });
	return new Response(object?.body ?? null, {
		status: asked ? 206 : 200,
		headers: {
			...headers,
			'Content-Length': String(length),
			...(asked && { 'Content-Range': `bytes ${from}-${to}/${size}` })
		}
	});
}
