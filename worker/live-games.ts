import { noStore } from './http.ts';
import { DurableObject } from 'cloudflare:workers';
import {
	LIVE_GAMES_API,
	parseLiveGamePath,
	sortLiveGames,
	type LiveGame,
	type LiveGameList
} from '../src/lib/core/sync/live-games.ts';
import {
	GAME_HISTORY_API,
	parseSince,
	type GameHistory
} from '../src/lib/core/sync/game-ledger.ts';
import type { GameAlert } from '../src/lib/core/sync/game-alerts.ts';
import type { AccountEnv } from './account/objects.ts';
import { gameLedger } from './game-ledger.ts';
import type { FriendsEnv } from './friends/routes.ts';
import { forgetListed, keepAlert, keptAlert, noteListed, tellOfGames } from './game-alerts.ts';
import { getUser } from './account/routes.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import { withAccount } from './room-accounts.ts';
import type { RoomEnv } from './room-env.ts';

export interface LiveGamesEnv extends RoomEnv, AccountEnv, AdminsEnv {
	LIVE_GAMES: DurableObjectNamespace<LiveGameIndex>;
}

/** Durable Objects can't be listed, so each room adds its code here when it opens. */
export function liveGameIndex(env: { LIVE_GAMES: DurableObjectNamespace<LiveGameIndex> }) {
	return env.LIVE_GAMES.get(env.LIVE_GAMES.idFromName('all'));
}

/**
 * The codes of the open rooms (plan J31): each room says what it holds when an admin asks, so
 * the list is never out of date and holds no game here. Beside them, each account's game alert
 * (worker/game-alerts.ts), told of the rooms new to Public games.
 */
export class LiveGameIndex extends DurableObject<LiveGamesEnv & FriendsEnv> {
	async add(code: string): Promise<void> {
		await this.ctx.storage.put(`room:${code}`, Date.now());
	}

	/** The room is gone: off the admins' list and Public games. */
	async remove(code: string): Promise<void> {
		await this.ctx.storage.delete([`room:${code}`, `public:${code}`]);
		await forgetListed(this.ctx.storage, code, true);
	}

	/** A room in Public games (public-games.ts); it says what it holds when the list is asked. */
	async list(code: string, host: string): Promise<void> {
		await this.ctx.storage.put(`public:${code}`, Date.now());
		await noteListed(this.ctx.storage, code, host);
	}

	async unlist(code: string): Promise<void> {
		await this.ctx.storage.delete(`public:${code}`);
		await forgetListed(this.ctx.storage, code, false);
	}

	async alertOf(account: string): Promise<GameAlert | null> {
		return keptAlert(this.ctx.storage, account);
	}

	async setAlert(account: string, alert: GameAlert | null): Promise<void> {
		await keepAlert(this.ctx.storage, account, alert);
	}

	async alarm(): Promise<void> {
		await tellOfGames(this.ctx.storage, this.env, Date.now());
	}

	/** The codes of the rooms in Public games. */
	async listed(): Promise<string[]> {
		const rooms = await this.ctx.storage.list<number>({ prefix: 'public:' });
		return [...rooms.keys()].map((key) => key.slice('public:'.length));
	}

	/** Each open room's code and when it opened. */
	async rooms(): Promise<{ code: string; opened: number }[]> {
		const rooms = await this.ctx.storage.list<number>({ prefix: 'room:' });
		return [...rooms].map(([key, opened]) => ({ code: key.slice('room:'.length), opened }));
	}
}

/** Every open room, each as it says it is now. */
export async function openGames(env: LiveGamesEnv): Promise<LiveGame[]> {
	const index = liveGameIndex(env);
	const games: LiveGame[] = [];
	await Promise.all(
		(await index.rooms()).map(async ({ code, opened }) => {
			const game = await env.ROOMS.get(env.ROOMS.idFromName(code)).liveGame(code, opened);
			// A room that has gone (closed or expired before it could say) leaves the list.
			if (game) games.push(game);
			else await index.remove(code);
		})
	);
	return sortLiveGames(games);
}

/** Closes the live games an account is watching: it was an admin's and isn't now, or was signed out. */
export async function endWatching(env: RoomEnv, account: string): Promise<void> {
	const rooms = await liveGameIndex(env).rooms();
	const told = await Promise.allSettled(
		rooms.map(({ code }) => env.ROOMS.get(env.ROOMS.idFromName(code)).endWatching(account))
	);
	const failed = told.filter(({ status }) => status === 'rejected').length;
	if (failed) console.error(`watching: ${failed} of ${rooms.length} rooms not told`);
}

/** The games played since the `since` in `url`, or all of them. */
export async function playedGames(env: LiveGamesEnv, url: URL): Promise<GameHistory> {
	const since = parseSince(url.searchParams.get('since'));
	return (await gameLedger(env)?.list(since)) ?? { games: [], rooms: [] };
}

/**
 * `GET /api/admin/games` lists the open rooms; `GET /api/admin/games/<code>` upgrades to a
 * read-only socket to one of them; `GET /api/admin/history?since=<ms>` is the games played in
 * rooms on every site (worker/game-ledger.ts). All answer 404 unless an admin account asks, so
 * the routes don't advertise themselves (as the reports inbox). Undefined for other paths.
 */
export async function handleLiveGames(
	request: Request,
	env: LiveGamesEnv,
	url: URL
): Promise<Response | undefined> {
	const history = url.pathname === GAME_HISTORY_API;
	if (!history && url.pathname !== LIVE_GAMES_API && !url.pathname.startsWith(`${LIVE_GAMES_API}/`))
		return undefined;
	const notFound = new Response('Not found', { status: 404, headers: noStore });
	if (request.method !== 'GET') return notFound;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return notFound;

	if (history) {
		return Response.json(await playedGames(env, url), { headers: noStore });
	}

	if (url.pathname === LIVE_GAMES_API) {
		return Response.json({ games: await openGames(env) } satisfies LiveGameList, {
			headers: noStore
		});
	}

	const code = parseLiveGamePath(url.pathname);
	if (!code || request.headers.get('Upgrade') !== 'websocket') return notFound;
	// The session cookie goes with any page's socket to us, so only our own pages may open one.
	if (request.headers.get('Origin') !== url.origin) return notFound;
	// The room keeps whose it is (`endWatching`). It sees this path and takes the socket as an admin's (Room.fetch); no other route
	// reaches a room with it.
	return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(await withAccount(request, env));
}
