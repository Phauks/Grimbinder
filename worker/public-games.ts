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
import {
	OPEN_GAMES_API,
	OPEN_GAMES_KEPT_S,
	openGamesFeed,
	type OpenGamesFeed
} from '../src/lib/core/sync/open-games-feed.ts';
import { publicGames as words } from '../src/lib/i18n/messages/en/public-games.ts';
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

/** The feed this copy of the Worker last built, so other sites reading it rarely wake a room. */
let feedKept: { feed: OpenGamesFeed; until: number } | undefined;

/**
 * Every listed game for other sites and apps (open-games-feed.ts): readable from any site, and
 * kept a minute here and in the browser's and Cloudflare's caches, so a site that reads it on
 * every visit costs one ask of each room a minute.
 */
async function openGames(
	request: Request,
	env: LiveGamesEnv & LimitsEnv,
	url: URL
): Promise<Response> {
	const headers = {
		'Content-Type': 'application/ld+json',
		'Access-Control-Allow-Origin': '*',
		'Cache-Control': `public, max-age=${OPEN_GAMES_KEPT_S}`
	};
	const now = Date.now();
	if (feedKept && feedKept.until > now) return Response.json(feedKept.feed, { headers });
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return new Response('Too many tries', { status: 429, headers: { ...headers, ...noStore } });
	const feed = openGamesFeed(sortPublicGames(await listedGames(env), now), url.origin, now, {
		title: words['public-games.feedTitle'],
		tag: (tag) => words[`public-games.tag.${tag}`]
	});
	feedKept = { feed, until: now + OPEN_GAMES_KEPT_S * 1000 };
	return Response.json(feed, { headers });
}

/** Undefined for any other path. */
export async function handlePublicGames(
	request: Request,
	env: LiveGamesEnv & LimitsEnv & FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === OPEN_GAMES_API) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return openGames(request, env, url);
	}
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
