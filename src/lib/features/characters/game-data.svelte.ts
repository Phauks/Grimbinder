import type { GameData } from '#lib/core/data/index.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/**
 * Official character data, fetched once from the synced files in `static/data/`, with our rules
 * for each character (the service worker precaches them all, so this works offline). Both load
 * only when a screen asks: together they are larger than the rest of Home.
 */
let data = $state<GameData | undefined>(undefined);
let loading: Promise<GameData> | undefined;

async function fetchJson(path: string): Promise<unknown> {
	// The character data is the largest file the app reads.
	const response = await fetchWithTimeout(path, { timeoutMs: SLOW_FETCH_TIMEOUT_MS });
	if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
	return response.json();
}

function read(): Promise<GameData> {
	return Promise.all([
		import('#lib/core/data/game-data.ts'),
		fetchJson('/data/roles.json'),
		fetchJson('/data/jinxes.json'),
		fetchJson('/data/nightsheet.json'),
		// The game that comes with the app, whose characters the same screens show.
		import('#lib/features/modes/included-game.ts').then((m) => m.loadIncludedGame())
	]).then(
		([{ loadGameData }, roles, jinxes, nightsheet]) =>
			(data = loadGameData({ roles, jinxes, nightsheet }))
	);
}

/** The service worker answering for this page, which has the files stored; none on a first visit. */
const answering = () => globalThis.navigator?.serviceWorker?.controller ?? undefined;

/**
 * Reads the files again by itself once they may be in reach: the connection is back, or the
 * service worker, which has them, now answers for this page (on a first visit it takes over a
 * moment after the page opens).
 */
let waiting = false;
function readOnceInReach(): void {
	if (waiting || typeof window === 'undefined') return;
	waiting = true;
	const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined;
	const again = () => {
		window.removeEventListener('online', again);
		worker?.removeEventListener('controllerchange', again);
		waiting = false;
		// Failing again, it waits again.
		loadOfficialData().catch(() => undefined);
	};
	window.addEventListener('online', again);
	worker?.addEventListener('controllerchange', again);
}

/** A failed read is not kept: the next call reads again. */
export function loadOfficialData(): Promise<GameData> {
	if (loading) return loading;
	const before = answering();
	loading = read()
		// The service worker took over meanwhile.
		.catch((e: unknown) => {
			if (answering() === before) throw e;
			return read();
		})
		.catch((e: unknown) => {
			loading = undefined;
			readOnceInReach();
			throw e;
		});
	return loading;
}

export const officialData = {
	get current() {
		return data;
	}
};
