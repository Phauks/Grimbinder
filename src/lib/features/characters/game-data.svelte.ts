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

export function loadOfficialData(): Promise<GameData> {
	loading ??= Promise.all([
		import('#lib/core/data/game-data.ts'),
		fetchJson('/data/roles.json'),
		fetchJson('/data/jinxes.json'),
		fetchJson('/data/nightsheet.json')
	]).then(
		([{ loadGameData }, roles, jinxes, nightsheet]) =>
			(data = loadGameData({ roles, jinxes, nightsheet }))
	);
	return loading;
}

export const officialData = {
	get current() {
		return data;
	}
};
