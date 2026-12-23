/**
 * Whether this device has what its captions need (model-files.ts), and getting or deleting it.
 * It is downloaded only when its owner presses Download, once, and an app update that changes
 * the runtime needs only that file again.
 */
import builtRuntime from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { servedPageInstead } from '#lib/features/offline/cache-rules.ts';
import { emptyCache } from '#lib/features/offline/empty-cache.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { MODEL_CACHE, MODEL_FILES, RUNTIME_BYTES, RUNTIME_SENT } from './model-files.ts';

/** The runtime's address on our site: a build gives it whole, with the site's name. */
export const runtimeUrl = new URL(builtRuntime, 'https://localhost').pathname;

/** A file to have here: how much of the download it is, and its whole size once unpacked. */
interface Wanted {
	path: string;
	sent: number;
	bytes: number;
}

const WANTED: readonly Wanted[] = [
	...Object.entries(MODEL_FILES).map(([path, bytes]) => ({ path, sent: bytes, bytes })),
	{ path: runtimeUrl, sent: RUNTIME_SENT, bytes: RUNTIME_BYTES }
];
const ALL = WANTED.reduce((sum, { sent }) => sum + sent, 0);

/** Whether this browser has what captions take; whether they keep up shows once they run. */
export function captionsHere(): boolean {
	return (
		typeof AudioWorkletNode !== 'undefined' &&
		typeof WebAssembly !== 'undefined' &&
		typeof DecompressionStream !== 'undefined' &&
		typeof caches !== 'undefined'
	);
}

class CaptionsModel {
	/**
	 * `missing` until downloaded; `stopped` when a download failed; `broken` when the model
	 * doesn't run on this device, until the app is opened again.
	 */
	state = $state<'looking' | 'missing' | 'downloading' | 'stopped' | 'ready' | 'broken'>('looking');
	/** How much of the download is here, 0 to 100. */
	percent = $state(0);
	#looked: Promise<void> | undefined;

	/** Looks for the files, once a visit. */
	look(): Promise<void> {
		this.#looked ??= this.#look();
		return this.#looked;
	}

	async #look(): Promise<void> {
		if (!captionsHere()) return void (this.state = 'broken');
		const missing = await this.#missing().catch(() => WANTED);
		if (this.state === 'looking') this.state = missing.length ? 'missing' : 'ready';
	}

	async #missing(): Promise<readonly Wanted[]> {
		const cache = await caches.open(MODEL_CACHE);
		const here = (await cache.keys()).map((request) => new URL(request.url).pathname);
		return WANTED.filter(({ path }) => !here.includes(path));
	}

	/** Downloads what isn't here; `true` once all of it is. */
	async download(): Promise<boolean> {
		await this.look();
		if (this.state !== 'missing' && this.state !== 'stopped') return this.state === 'ready';
		this.state = 'downloading';
		try {
			const cache = await caches.open(MODEL_CACHE);
			const missing = await this.#missing();
			let here = ALL - missing.reduce((sum, { sent }) => sum + sent, 0);
			for (const file of missing) {
				const body = await fetched(file, (share) => {
					this.percent = Math.floor((100 * (here + share * file.sent)) / ALL);
				});
				await cache.put(file.path, new Response(body));
				here += file.sent;
			}
			// An older runtime's file is of no more use.
			for (const request of await cache.keys())
				if (!WANTED.some(({ path }) => path === new URL(request.url).pathname))
					await cache.delete(request);
			this.state = 'ready';
			return true;
		} catch (error) {
			console.warn('captions download', String(error));
			this.state = 'stopped';
			return false;
		}
	}

	async remove(): Promise<void> {
		await emptyCache(caches, MODEL_CACHE);
		this.percent = 0;
		this.state = 'missing';
	}

	/** The model failed here. */
	broke(why: string): void {
		console.warn('captions', why);
		this.state = 'broken';
	}
}

/** A slow connection takes as long as it takes, but one that brings nothing for this long is dead. */
const STALLED_MS = 30_000;
const LONGEST_MS = 60 * 60_000;

/** A whole file, telling `far` the share of it that has come. */
async function fetched({ path, bytes }: Wanted, far: (share: number) => void): Promise<Blob> {
	const stalled = new AbortController();
	const stall = () => setTimeout(() => stalled.abort(new Error(`${path}: stalled`)), STALLED_MS);
	let timer = stall();
	try {
		// Kept in our own cache, so not in the browser's too.
		const response = await fetchWithTimeout(path, {
			cache: 'no-store',
			signal: stalled.signal,
			timeoutMs: LONGEST_MS
		});
		if (!response.ok || !response.body) throw new Error(`${path}: ${response.status}`);
		if (servedPageInstead(path, response.headers.get('Content-Type')))
			throw new Error(`${path}: not there`);
		const chunks: BlobPart[] = [];
		let got = 0;
		const reader = response.body.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			clearTimeout(timer);
			timer = stall();
			chunks.push(value);
			got += value.length;
			far(Math.min(1, got / bytes));
		}
		if (got !== bytes) throw new Error(`${path}: ${got} of ${bytes} bytes`);
		return new Blob(chunks);
	} finally {
		clearTimeout(timer);
	}
}

export const captionsModel = new CaptionsModel();
