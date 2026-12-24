/**
 * Whether Streamer mode is on, left where the offline worker can read it: a notification shows
 * over whatever is on the screen, the app open or not, and the worker can't read localStorage,
 * where the setting is kept. An entry in the runtime cache, beside the worker's own marks.
 */
import { RUNTIME_CACHE } from './cache-rules.ts';

const STREAMER_MODE_KEY = '/__streamer-mode';

/** Leaves the mark, or takes it away; without Cache Storage no worker shows notifications. */
export async function markStreamerMode(
	store: CacheStorage | undefined,
	on: boolean
): Promise<void> {
	try {
		if (!store || (!on && !(await store.has(RUNTIME_CACHE)))) return;
		const cache = await store.open(RUNTIME_CACHE);
		if (on) await cache.put(STREAMER_MODE_KEY, new Response('on'));
		else await cache.delete(STREAMER_MODE_KEY);
	} catch {
		// Storage full or blocked: notifications keep their words.
	}
}

/** Read by the worker; false when storage can't be read, so a notification always shows. */
export async function streamerModeMarked(store: CacheStorage): Promise<boolean> {
	try {
		return !!(await (await store.open(RUNTIME_CACHE)).match(STREAMER_MODE_KEY));
	} catch {
		return false;
	}
}
