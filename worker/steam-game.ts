/**
 * `POST /api/steam-game`: what Steam says of a Tabletop Simulator game on its Workshop, for Import
 * a table (`core/tabletop-simulator/steam-game.ts`). Steam's answer carries no CORS header, so a
 * browser can't ask. Nothing is kept or logged of the item or its maker, and the game's file never
 * comes through here: the answer names its address on Steam, and the browser gets it there.
 */
import { isObject } from '../src/lib/core/tabletop-simulator/save-json.ts';
import {
	isSteamItem,
	readSteamAnswer,
	STEAM_GAME_API
} from '../src/lib/core/tabletop-simulator/steam-game.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import { USER_AGENT } from './user-agent.ts';

/** Needs no key: https://partner.steamgames.com/doc/webapi/ISteamRemoteStorage */
const STEAM = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';
const WAIT_MS = 8000;

export interface SteamGameEnv extends LimitsEnv {
	CONNECTOR_ASKS: RateLimit;
	OTHER_SITES?: string;
}

const answer = (body: unknown, status = 200) =>
	Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function handleSteamGame(
	request: Request,
	env: SteamGameEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== STEAM_GAME_API) return undefined;
	if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
	if (env.OTHER_SITES === 'off') return new Response('Other sites are off', { status: 503 });
	// Steam lets one app ask 100,000 times a day (https://steamcommunity.com/dev/apiterms).
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (!(await allowed(env, env.CONNECTOR_ASKS, caller)))
		return answer({ error: 'Too many at once. Try again in a minute.' }, 429);
	const body: unknown = await request.json().catch(() => undefined);
	const id = isObject(body) ? body.id : undefined;
	if (typeof id !== 'string' || !isSteamItem(id)) return answer({ error: 'No such item.' }, 400);
	try {
		const response = await fetch(STEAM, {
			method: 'POST',
			headers: { 'User-Agent': USER_AGENT },
			body: new URLSearchParams({ itemcount: '1', 'publishedfileids[0]': id }),
			// An answer that sends us elsewhere isn't Steam's own.
			redirect: 'manual',
			signal: AbortSignal.timeout(WAIT_MS)
		});
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(`Steam answered with HTTP ${response.status}`);
		}
		return answer(readSteamAnswer(await response.json(), id));
	} catch {
		return answer({ error: 'Steam didn’t answer.' }, 502);
	}
}
