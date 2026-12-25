import {
	PUBLIC_GAMES_API,
	PUBLIC_GAMES_NOW_API,
	publicGamePath,
	publicGamePingPath,
	type PublicGame,
	type PublicGameList
} from '#lib/core/sync/public-games.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';

async function readList(api: string): Promise<PublicGame[]> {
	const response = await fetchWithTimeout(api);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return ((await response.json()) as PublicGameList).games;
}

/** Every listed game, soonest first (the Worker sorts them). */
export const listPublicGames = (): Promise<PublicGame[]> => readList(PUBLIC_GAMES_API);

/** The few with a seat to take, for Home; up to a minute old. */
export const publicGamesNow = (): Promise<PublicGame[]> => readList(PUBLIC_GAMES_NOW_API);

/** One listed game; undefined once it is no longer listed. */
export async function loadPublicGame(code: string): Promise<PublicGame | undefined> {
	const response = await fetchWithTimeout(publicGamePath(code));
	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as PublicGame;
}

/**
 * The round trip to a listed game's room, in ms: the better of two, since the first can pay
 * for a connection being set up. Undefined when it can't be reached.
 */
export async function pingPublicGame(code: string): Promise<number | undefined> {
	let best: number | undefined;
	for (let i = 0; i < 2; i++) {
		const started = performance.now();
		try {
			const response = await fetchWithTimeout(publicGamePingPath(code), { cache: 'no-store' });
			if (!response.ok) return best;
		} catch {
			return best;
		}
		const ms = Math.round(performance.now() - started);
		best = best === undefined ? ms : Math.min(best, ms);
	}
	return best;
}
