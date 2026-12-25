/**
 * The other end of Test speed (core/sync/speed-test.ts): `GET /api/speed/<bytes>` sends that many
 * random bytes, and `POST /api/speed` takes some and keeps nothing.
 */
import { MAX_SPEED_BYTES } from '#lib/core/sync/speed-test.ts';
import { clientAddress, text } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';

export interface SpeedEnv extends LimitsEnv {
	SPEED_TESTS: RateLimit;
}

/** The most `crypto.getRandomValues` makes at once. */
const CHUNK = 65_536;

export async function handleSpeed(
	request: Request,
	env: SpeedEnv,
	url: URL
): Promise<Response | undefined> {
	const [, size] = url.pathname.match(/^\/api\/speed(?:\/(\d{1,9}))?$/) ?? [];
	const upload = url.pathname === '/api/speed';
	if (!upload && !size) return undefined;
	if (request.method !== (upload ? 'POST' : 'GET')) return text('Method not allowed', 405);
	const bytes = upload ? Number(request.headers.get('Content-Length') ?? 0) : Number(size);
	if (bytes > MAX_SPEED_BYTES) return text('Too much', 413);
	if (!(await allowed(env, env.SPEED_TESTS, clientAddress(request))))
		return text('Too many tests. Try again in a minute.', 429);
	return upload ? take(request) : send(bytes);
}

/** Random bytes, so nothing on the way can make them smaller. */
function send(bytes: number): Response {
	const chunk = crypto.getRandomValues(new Uint8Array(CHUNK));
	let left = bytes;
	const body = new ReadableStream<Uint8Array>({
		pull(out) {
			if (left > 0) out.enqueue(chunk.slice(0, Math.min(left, CHUNK)));
			left -= CHUNK;
			if (left <= 0) out.close();
		}
	});
	return new Response(body, {
		headers: {
			'Content-Type': 'application/octet-stream',
			'Cache-Control': 'no-store, no-transform'
		}
	});
}

/** Reads what comes to its end, or to the most it takes: a sender may not say how much. */
async function take(request: Request): Promise<Response> {
	let taken = 0;
	for await (const chunk of request.body ?? []) {
		taken += (chunk as Uint8Array).byteLength;
		if (taken > MAX_SPEED_BYTES) return text('Too much', 413);
	}
	return text('', 200);
}
