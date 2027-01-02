/**
 * The live rooms' HTTP routes, split from room.ts: opening a room, its preview and socket, and
 * its pictures. The Room object itself is in room.ts.
 */
import { makeRoomCode, normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import { parseRoomImagePath } from '../src/lib/core/sync/room-images.ts';
import { parseRoomTablePath } from '../src/lib/core/sync/room-table.ts';
import { parseRoomScriptPath } from '../src/lib/core/sync/own-files.ts';
import { parseRoomArtPath } from '../src/lib/core/sync/room-art.ts';
import {
	parsePlaceLookPath,
	parseRoomBackgroundPath
} from '../src/lib/core/sync/room-background.ts';
import { parseRoomClockPath } from '../src/lib/core/sync/room-clock.ts';
import { parseRoomSoundPackPath } from '../src/lib/core/sync/room-sound-packs.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';
import type { AccountEnv } from './account/objects.ts';
import { clientAddress } from './http.ts';
import type { AdminsEnv } from './admins.ts';
import { handleCallHost } from './call-host.ts';
import { withAccount } from './room-accounts.ts';
import type { RoomEnv } from './room-env.ts';
import { handleMove } from './room-move.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';

/**
 * `POST /api/rooms` opens a room (body: the host key's hash) and returns its code;
 * `GET /api/room/<code>` says whether it is open and what game it holds (`RoomPreview`), or
 * upgrades to the room's WebSocket; `/api/room/<code>/image/<hash>` uploads (PUT) or loads
 * (GET) one of its pictures, and `/api/room/<code>/art/<hash>` its character art pack,
 * `/api/room/<code>/sounds/<hash>` a sound pack and `/api/room/<code>/clock/<hash>` its
 * nomination clock, `/api/room/<code>/background/<hash>` its layered background,
 * `/api/room/<code>/place/<hash>` the background of one of its places,
 * `/api/room/<code>/table` the pieces of a table opened from a file and `.../table/<hash>` one of
 * its pictures, `.../table/book/<hash>` a part of a rulebook; `/api/room/<code>/call-host` is for the program that carries its call
 * (call-host.ts), and `/api/room/<code>/move` for someone going between their browser and our app
 * (room-move.ts).
 * Returns undefined for other paths.
 */
export async function handleRoom(
	request: Request,
	env: RoomEnv & AccountEnv & AdminsEnv & LimitsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === '/api/rooms') {
		if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
		if (!(await allowed(env, env.ROOM_CREATES, clientAddress(request))))
			return new Response('Too many rooms', { status: 429 });
		const body = (await readCappedJson(request, 1000)) as { hostKeyHash?: unknown } | undefined;
		const hash = body?.hostKeyHash;
		if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) {
			return new Response('Bad request', { status: 400 });
		}
		// Public games judges the trip to the room by where it was opened (public-games.ts).
		const country = (request.cf as { country?: string } | undefined)?.country;
		// 10^6 codes and rooms last a day, so a free one is found within a few tries.
		for (let attempt = 0; attempt < 8; attempt++) {
			const code = makeRoomCode(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
			if (await env.ROOMS.get(env.ROOMS.idFromName(code)).open(hash, code, country)) {
				return Response.json({ code });
			}
		}
		return new Response('No free room code', { status: 503 });
	}
	const callHost = await handleCallHost(request, env, url);
	if (callHost) return callHost;
	const move = await handleMove(request, env, url);
	if (move) return move;
	const image =
		parseRoomImagePath(url.pathname) ??
		parseRoomArtPath(url.pathname) ??
		parseRoomSoundPackPath(url.pathname) ??
		parseRoomClockPath(url.pathname) ??
		parseRoomBackgroundPath(url.pathname) ??
		parsePlaceLookPath(url.pathname) ??
		parseRoomScriptPath(url.pathname);
	const table = parseRoomTablePath(url.pathname);
	if (image || table) {
		const code = normaliseRoomCode((image ?? table)!.code);
		if (!code) return new Response('Invalid room code', { status: 400 });
		// Uploads count as opening rooms; loading needs the picture's hash, which can't be guessed.
		if (
			request.method === 'PUT' &&
			!(await allowed(env, table ? env.TABLE_PICTURES : env.ROOM_CREATES, clientAddress(request)))
		) {
			return new Response('Too many pictures', { status: 429 });
		}
		return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
	}
	const match = url.pathname.match(/^\/api\/room\/([^/]+)$/);
	if (!match) return undefined;
	const code = normaliseRoomCode(match[1]);
	if (!code) return new Response('Invalid room code', { status: 400 });
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
	// Limits guessing codes: a room shows only names and seats, but strangers shouldn't browse.
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return new Response('Too many tries', { status: 429 });
	return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(await withAccount(request, env));
}
