/**
 * The live rooms this phone joined (Trevor, 2026-10-19: the Join screen shows "recently
 * played or active games that I entered"), newest first, kept on the device only. A room
 * leaves the list once it is found closed.
 */
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:room-recent';
/** Games still going on come on top of these: other rooms never push one off the list. */
export const MAX_RECENT_ROOMS = 5;
export const MAX_GOING_ROOMS = 20;

export interface RecentRoom {
	code: string;
	/** The game's script name, once the room sent it. */
	script?: string;
	/** Milliseconds since the epoch, when this phone last opened it. */
	at: number;
	/**
	 * Last opened as a Public Town display, so it opens that way again (Trevor, 2026-10-26:
	 * "shouldn't it reopen to that mode").
	 */
	town?: true;
	/** A slow game (plan M198), once the room said so. */
	slow?: true;
	/** Its game had begun and wasn't over, so the room keeps it for weeks (plan M259). */
	going?: true;
}

/** The newest few, and every game still going on. */
function kept(rooms: RecentRoom[]): RecentRoom[] {
	const lasts = (r: RecentRoom) => !!r.slow || !!r.going;
	const others = rooms.filter((r) => !lasts(r)).slice(0, MAX_RECENT_ROOMS);
	const going = rooms.filter(lasts).slice(0, MAX_GOING_ROOMS);
	return rooms.filter((r) => others.includes(r) || going.includes(r));
}

export function parseRecentRooms(raw: unknown): RecentRoom[] {
	if (!Array.isArray(raw)) return [];
	const rooms: RecentRoom[] = [];
	for (const item of raw) {
		if (typeof item !== 'object' || item === null) continue;
		const { code, script, at, town, slow, going } = item as Record<string, unknown>;
		const valid = typeof code === 'string' ? normaliseRoomCode(code) : null;
		if (!valid || typeof at !== 'number' || rooms.some((r) => r.code === valid)) continue;
		rooms.push({
			code: valid,
			...(typeof script === 'string' ? { script } : {}),
			at,
			...(town === true ? { town } : {}),
			...(slow === true ? { slow } : {}),
			...(going === true ? { going } : {})
		});
	}
	return kept(rooms);
}

/**
 * `room` first, keeping its script name when this visit has none yet. The way it was opened
 * is this visit's: joining as a player after a Public Town visit opens it as a player next.
 */
export function withRecentRoom(rooms: RecentRoom[], room: RecentRoom): RecentRoom[] {
	const old = rooms.find((r) => r.code === room.code);
	const script = room.script ?? old?.script;
	return kept([
		{
			code: room.code,
			...(script !== undefined ? { script } : {}),
			at: room.at,
			...(room.town ? { town: true as const } : {}),
			...((room.slow ?? old?.slow) ? { slow: true as const } : {}),
			...((room.going ?? old?.going) ? { going: true as const } : {})
		},
		...rooms.filter((r) => r.code !== room.code)
	]);
}

export function recentRooms(): RecentRoom[] {
	return parseRecentRooms(readStored(KEY));
}

/** `town`: opened as a Public Town display rather than joined as a player. */
export function rememberRoom(code: string, script?: string, town = false): void {
	writeStored(
		KEY,
		withRecentRoom(recentRooms(), { code, script, at: Date.now(), ...(town ? { town } : {}) })
	);
}

/** What room `code` plays now, as the room says: a slow game, or one that goes on, by its name. */
export function noteRoomGame(
	code: string,
	{ slow, going, name }: { slow: boolean; going: boolean; name?: string }
): void {
	const rooms = recentRooms();
	const room = rooms.find((r) => r.code === code);
	if (!room) return;
	const script = name ?? room.script;
	if (!!room.slow === slow && !!room.going === going && room.script === script) return;
	const { slow: _slow, going: _going, ...rest } = room;
	void [_slow, _going];
	const next: RecentRoom = {
		...rest,
		...(script !== undefined && { script }),
		...(slow && { slow }),
		...(going && { going })
	};
	writeStored(
		KEY,
		rooms.map((r) => (r === room ? next : r))
	);
}

export function forgetRecentRoom(code: string): void {
	writeStored(
		KEY,
		recentRooms().filter((r) => r.code !== code)
	);
}
