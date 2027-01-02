/**
 * `POST /api/table-picture-fetch`: a picture of an imported Tabletop Simulator table, from a site
 * that doesn't let a browser read it (src/lib/core/tabletop-simulator/fetched-pictures.ts). Only
 * for a signed-in person and only from the sites listed there, so this is no open proxy. It goes
 * straight through: nothing is kept, and the site learns nothing of who asked.
 */
import {
	FETCHED_PICTURE_API,
	isFetchedForUs,
	MAX_FETCHED_BYTES,
	type PictureWanted
} from '../src/lib/core/tabletop-simulator/fetched-pictures.ts';
import { tablePictureType } from '../src/lib/core/tabletop-simulator/pictures.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';
import { isSuspended, type AccountEnv } from './account/objects.ts';
import { getUser, sameOriginJson } from './account/routes.ts';
import { noStore, text } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import { USER_AGENT } from './user-agent.ts';

export interface PictureFetchEnv extends AccountEnv, LimitsEnv {
	/** Per-account limit on pictures fetched (wrangler.jsonc). */
	PICTURE_FETCHES: RateLimit;
}

const TIMEOUT_MS = 30_000;
/** PNG's mark, the longest that `tablePictureType` looks for. */
const MARK_BYTES = 8;

export async function handlePictureFetch(
	request: Request,
	env: PictureFetchEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== FETCHED_PICTURE_API) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const user = await getUser(request, env);
	if (!user) return text('Sign in first', 401);
	if (await isSuspended(env, user.userId)) return text('This account is suspended', 403);
	const wanted = (await readCappedJson(request, 4000)) as Partial<PictureWanted> | undefined;
	const link = wanted?.link;
	if (!isFetchedForUs(link)) return text('Not a site we fetch from', 400);
	if (!(await allowed(env, env.PICTURE_FETCHES, user.userId)))
		return text('Too many pictures. Wait a minute, then try again.', 429);
	return (await pictureAt(link)) ?? text('No picture there', 502);
}

/** The picture as it arrives, or nothing when that is no picture, or too large a one. */
async function pictureAt(link: string): Promise<Response | undefined> {
	const ended = AbortSignal.timeout(TIMEOUT_MS);
	try {
		// A site that sends us on is not followed: none of those listed does.
		const answer = await fetch(link, {
			headers: { 'User-Agent': USER_AGENT, Accept: 'image/png, image/jpeg' },
			redirect: 'manual',
			signal: ended
		});
		const body = answer.status === 200 ? answer.body : null;
		if (!body || Number(answer.headers.get('Content-Length') ?? 0) > MAX_FETCHED_BYTES) {
			await answer.body?.cancel();
			return undefined;
		}
		const reader = body.getReader();
		const start = await firstBytes(reader);
		const type = tablePictureType(start);
		if (!type) {
			await reader.cancel();
			return undefined;
		}
		return new Response(passedOn(start, reader), {
			headers: {
				...noStore,
				'Content-Type': type,
				'X-Content-Type-Options': 'nosniff',
				'Content-Security-Policy': "default-src 'none'"
			}
		});
	} catch {
		return undefined;
	}
}

type Reader = ReadableStreamDefaultReader<Uint8Array>;

/** Enough of the file to tell what it is; all of it when it is shorter than that. */
async function firstBytes(reader: Reader): Promise<Uint8Array> {
	let start = new Uint8Array();
	while (start.length < MARK_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		const longer = new Uint8Array(start.length + value.length);
		longer.set(start);
		longer.set(value, start.length);
		start = longer;
	}
	return start;
}

/** Sheets are large and several come at once, so none is held whole; one past the limit fails. */
function passedOn(start: Uint8Array, reader: Reader): ReadableStream<Uint8Array> {
	let sent = start.length;
	return new ReadableStream({
		start: (out) => out.enqueue(start),
		async pull(out) {
			const { done, value } = await reader.read();
			if (done) return out.close();
			sent += value.length;
			if (sent <= MAX_FETCHED_BYTES) return out.enqueue(value);
			await reader.cancel();
			out.error(new Error('Too large'));
		},
		cancel: (why) => reader.cancel(why)
	});
}
