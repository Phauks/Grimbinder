/**
 * Test speed's moves: bytes to and from the app's own server (worker/speed.ts), timed. Apart from
 * speed-test.svelte.ts, so a game doesn't download it before someone presses Test speed.
 */
import { MAX_SPEED_BYTES, roundSpeed, speedOf } from '#lib/core/sync/speed-test.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/** The most `crypto.getRandomValues` makes at once. */
const CHUNK = 65_536;

/** This device's speeds in Mbps, each told as it is known: the download, then the upload. */
export async function measureSpeed(
	onDownload: (speed: number) => void,
	onUpload: (speed: number) => void
): Promise<void> {
	/** How long the server takes to answer, in ms, so an upload isn't charged for it. */
	let trip = 0;
	const fetchBytes = async (bytes: number): Promise<number> => {
		const asked = performance.now();
		const answer = await fetchWithTimeout(`/api/speed/${bytes}`, {
			cache: 'no-store',
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		const began = performance.now();
		if (!answer.ok) throw new Error(`speed test: ${answer.status}`);
		trip = began - asked;
		await answer.arrayBuffer();
		return performance.now() - began;
	};
	const send = async (body: Blob): Promise<number> => {
		const began = performance.now();
		const answer = await fetchWithTimeout('/api/speed', {
			method: 'POST',
			body,
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		if (!answer.ok) throw new Error(`speed test: ${answer.status}`);
		return performance.now() - began - trip;
	};
	onDownload(roundSpeed(await speedOf(fetchBytes)));
	const random = randomBytes();
	onUpload(roundSpeed(await speedOf((bytes) => send(random.slice(0, bytes)))));
}

/** Random, so nothing on the way can make it smaller. */
function randomBytes(): Blob {
	const chunk = crypto.getRandomValues(new Uint8Array(CHUNK));
	return new Blob(Array.from({ length: Math.ceil(MAX_SPEED_BYTES / CHUNK) }, () => chunk));
}
