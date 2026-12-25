/**
 * Public games' routes (public-games.ts): anyone may read the list, one listed game, and time
 * the trip to it. The index keeps only codes; each room says what it holds when asked, and a
 * room that has gone or stopped being listed leaves the list.
 */
import { clientAddress, noStore } from './http.ts';
import {
	gamesNow,
	PUBLIC_GAMES_API,
	PUBLIC_GAMES_NOW_API,
	parsePublicGamePath,
	sortPublicGames,
	type PublicGame,
	type PublicGameList
} from '../src/lib/core/sync/public-games.ts';
import { publicLinks } from './friends/looks.ts';
import type { FriendsEnv } from './friends/routes.ts';
import { liveGameIndex } from './live-games.ts';
import type { LiveGamesEnv } from './live-games.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';

/** Every listed game, asked of its own room; a room that has gone leaves the list. */
async function listedGames(env: LiveGamesEnv): Promise<PublicGame[]> {
	const index = liveGameIndex(env);
	const games: PublicGame[] = [];
	await Promise.all(
		(await index.listed()).map(async (code) => {
			const game = await env.ROOMS.get(env.ROOMS.idFromName(code)).publicGame(code);
			if (game) games.push(game);
			else await index.unlist(code);
		})
	);
	return games;
}

/** How long Home's games are kept before the rooms are asked again. */
const NOW_KEPT_MS = 60_000;
/** What this copy of the Worker last answered Home, so a visit there rarely wakes a room. */
let kept: { games: PublicGame[]; until: number } | undefined;

/** Undefined for any other path. */
export async function handlePublicGames(
	request: Request,
	env: LiveGamesEnv & LimitsEnv & FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	const one = parsePublicGamePath(url.pathname);
	const forHome = url.pathname === PUBLIC_GAMES_NOW_API;
	if (url.pathname !== PUBLIC_GAMES_API && !forHome && !one) return undefined;
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
	if (forHome && kept && kept.until > Date.now())
		return Response.json({ games: kept.games } satisfies PublicGameList, { headers: noStore });
	// The list and each game are public, but each read wakes rooms, so callers are limited.
	if (!one?.ping && !(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return new Response('Too many tries', { status: 429 });
	if (one) {
		const game = await env.ROOMS.get(env.ROOMS.idFromName(one.code)).publicGame(one.code);
		if (!game) return new Response('Not found', { status: 404, headers: noStore });
		if (one.ping) return new Response(null, { status: 204, headers: noStore });
		const hostLinks = game.host ? await publicLinks(env, game.host) : undefined;
		return Response.json({ ...game, ...(hostLinks ? { hostLinks } : {}) } satisfies PublicGame, {
			headers: noStore
		});
	}
	const games = await listedGames(env);
	if (forHome) {
		const now = Date.now();
		kept = { games: gamesNow(games, now), until: now + NOW_KEPT_MS };
		return Response.json({ games: kept.games } satisfies PublicGameList, { headers: noStore });
	}
	return Response.json({ games: sortPublicGames(games, Date.now()) } satisfies PublicGameList, {
		headers: noStore
	});
}
