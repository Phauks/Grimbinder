/**
 * Public games' routes (public-games.ts): anyone may read the list, one listed game, and time
 * the trip to it. The index keeps only codes; each room says what it holds when asked, and a
 * room that has gone or stopped being listed leaves the list.
 */
import { clientAddress, noStore } from './http.ts';
import {
	PUBLIC_GAMES_API,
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

/** Undefined for any other path. */
export async function handlePublicGames(
	request: Request,
	env: LiveGamesEnv & LimitsEnv & FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	const one = parsePublicGamePath(url.pathname);
	if (url.pathname !== PUBLIC_GAMES_API && !one) return undefined;
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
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
	const index = liveGameIndex(env);
	const games: PublicGame[] = [];
	await Promise.all(
		(await index.listed()).map(async (code) => {
			const game = await env.ROOMS.get(env.ROOMS.idFromName(code)).publicGame(code);
			if (game) games.push(game);
			else await index.unlist(code);
		})
	);
	return Response.json({ games: sortPublicGames(games, Date.now()) } satisfies PublicGameList, {
		headers: noStore
	});
}
