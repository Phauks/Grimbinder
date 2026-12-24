/**
 * Game alerts (src/lib/core/sync/game-alerts.ts), kept by the index of open rooms
 * (worker/live-games.ts), as both are this site's own: a game listed on a preview reaches nobody
 * who asked on the live site. A game newly in Public games waits a moment, so its host can set
 * it up or take it back, then goes once to each account it suits.
 */
import {
	alertWants,
	GAME_ALERTS_API,
	parseGameAlert,
	publicGameTtl,
	type GameAlert,
	type GameAlertState
} from '../src/lib/core/sync/game-alerts.ts';
import { hasFreeSeat, type PublicGame } from '../src/lib/core/sync/public-games.ts';
import { isAdult } from './account/objects.ts';
import { getUser, readBody, sameOriginJson } from './account/routes.ts';
import { devicesToPush } from './friends/push-devices.ts';
import { fail, friendBook, json, type FriendsEnv } from './friends/routes.ts';
import { liveGameIndex, type LiveGamesEnv } from './live-games.ts';
import { pushToPhones, type PushTarget } from './push.ts';

/** How long a game is in Public games before anyone is told. */
export const ALERT_WAIT_MS = 30 * 1000;
/** An account is told of one game in this long, however many open. */
export const ALERT_QUIET_MS = 60 * 60 * 1000;

const ALERT = 'alert:';
const WAITING = 'fresh:';
const TOLD = 'told:';

interface KeptAlert {
	alert: GameAlert;
	/** When the account was last told of a game. */
	told?: number;
}
interface Waiting {
	/** The host's account, which isn't told of its own game. */
	host: string;
	at: number;
}

export const keptAlert = async (storage: DurableObjectStorage, account: string) =>
	(await storage.get<KeptAlert>(ALERT + account))?.alert ?? null;

export async function keepAlert(
	storage: DurableObjectStorage,
	account: string,
	alert: GameAlert | null
): Promise<void> {
	if (!alert) return void (await storage.delete(ALERT + account));
	const old = await storage.get<KeptAlert>(ALERT + account);
	await storage.put(ALERT + account, { ...old, alert } satisfies KeptAlert);
}

/** A game is in Public games: told of in a moment, unless this room was before. */
export async function noteListed(
	storage: DurableObjectStorage,
	code: string,
	host: string
): Promise<void> {
	if ((await storage.get(TOLD + code)) || (await storage.get(WAITING + code))) return;
	const at = Date.now() + ALERT_WAIT_MS;
	await storage.put(WAITING + code, { host, at } satisfies Waiting);
	if ((await storage.getAlarm()) === null) await storage.setAlarm(at);
}

/** The room is gone, or its game left Public games before anyone was told. */
export async function forgetListed(
	storage: DurableObjectStorage,
	code: string,
	room: boolean
): Promise<void> {
	await storage.delete(room ? [WAITING + code, TOLD + code] : [WAITING + code]);
}

/** Tells of the games that have waited, and sets the alarm for the next. */
export async function tellOfGames(
	storage: DurableObjectStorage,
	env: LiveGamesEnv & FriendsEnv,
	now: number
): Promise<void> {
	const waiting = [...(await storage.list<Waiting>({ prefix: WAITING }))];
	for (const [key, { host, at }] of waiting) {
		if (at > now) continue;
		const code = key.slice(WAITING.length);
		await storage.delete(key);
		await storage.put(TOLD + code, now);
		const game = await env.ROOMS.get(env.ROOMS.idFromName(code)).publicGame(code);
		if (game && canJoin(game)) await tellOf(storage, env, game, host, now);
	}
	const next = waiting.map(([, { at }]) => at).filter((at) => at > now);
	if (next.length && (await storage.getAlarm()) === null) {
		await storage.setAlarm(Math.min(...next));
	}
}

/** Before the board has seats there are none to count, and all are free. */
const canJoin = (game: PublicGame) =>
	hasFreeSeat(game) || (game.playing === undefined && game.seats.length === 0);

async function tellOf(
	storage: DurableObjectStorage,
	env: FriendsEnv,
	game: PublicGame,
	host: string,
	now: number
): Promise<void> {
	const startsAt = game.listing.startsAt ?? now;
	const suits = { id: game.game.id, language: game.listing.language, startsAt };
	// Blocked either way, a host and a player don't hear of each other.
	const apart = new Set([host, ...(await friendBook(env, host).apart())]);
	const kept = await storage.list<KeptAlert>({ prefix: ALERT });
	const told = [...kept].filter(
		([key, { alert, told }]) =>
			!apart.has(key.slice(ALERT.length)) &&
			(told === undefined || told <= now - ALERT_QUIET_MS) &&
			alertWants(alert, suits)
	);
	const message = {
		type: 'public-game',
		code: game.code,
		name: game.listing.name,
		game: game.game.name
	} as const;
	await Promise.allSettled(
		told.map(async ([key, { alert }]) => {
			const account = key.slice(ALERT.length);
			const to = await devicesToPush(env, account, 'alerts');
			if (!to.length) return;
			await storage.put(key, { alert, told: now } satisfies KeptAlert);
			const targets = to.map((address): PushTarget => [address.endpoint, address, account]);
			const gone = await pushToPhones(env, targets, message, publicGameTtl(startsAt, now));
			if (gone.length) await friendBook(env, account).dropPushDevices(gone, 'alerts');
		})
	);
}

/** `GAME_ALERTS_API`, for a signed-in account; undefined for any other path. */
export async function handleGameAlerts(
	request: Request,
	env: LiveGamesEnv & FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== GAME_ALERTS_API) return undefined;
	if (request.method !== 'GET' && request.method !== 'PUT') {
		return fail(405, 'Method not allowed');
	}
	if (request.method === 'PUT' && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const index = liveGameIndex(env);
	if (request.method === 'GET') {
		return json({ alert: await index.alertOf(auth.userId) } satisfies GameAlertState);
	}
	const sent = (await readBody(request))?.alert;
	const alert = sent === null ? null : parseGameAlert(sent);
	if (alert === undefined) return fail(400, 'Bad request.');
	// As joining one does (worker/room-listing.ts).
	if (alert && !(await isAdult(env, auth.userId))) {
		return fail(403, 'You must be 18 or over for public games.');
	}
	await index.setAlert(auth.userId, alert);
	return json({ alert } satisfies GameAlertState);
}
