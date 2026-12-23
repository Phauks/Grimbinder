/** One spoken line as the small file captions send: Opus in WebM, about a tenth of its samples. */
import { encodeVoice } from '#lib/core/record/opus.ts';
import { webmOf } from '#lib/core/record/webm.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import opusUrl from '@evan/opus/wasm/opus.wasm?url';

let opus: Promise<WebAssembly.Module> | undefined;

/** Loads the encoder (about 330 KB, once), so the first line needn't wait for it. */
export function encoder(): Promise<WebAssembly.Module> {
	opus ??= fetchWithTimeout(opusUrl, { timeoutMs: SLOW_FETCH_TIMEOUT_MS })
		.then(async (response) => {
			if (!response.ok) throw new Error(`opus ${response.status}`);
			return WebAssembly.compile(await response.arrayBuffer());
		})
		.catch((error: unknown) => {
			opus = undefined;
			throw error;
		});
	return opus;
}

export async function lineFile(pcm: Int16Array): Promise<Uint8Array> {
	return webmOf(await encodeVoice(await encoder(), pcm), pcm.length);
}
