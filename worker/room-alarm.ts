/**
 * A room's one alarm. A Durable Object has a single alarm
 * (developers.cloudflare.com/durable-objects/api/alarms/), and a room may need it for two things:
 * to be deleted once nobody has used it for long enough, and for what happens in its game with the
 * time alone. A slow game's day or night ends, its players' plans run (core/sync/slow-room.ts) and
 * its old messages go; any other's players are told that their Storyteller is away
 * (core/sync/room-stand-in.ts). A room with such a moment to come keeps when it expires, so the
 * alarm can tell which of the two it rang for.
 */
import { everyTown } from '../src/lib/core/sync/room-game-towns.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { nextAwayMoment } from '../src/lib/core/sync/room-stand-in.ts';
import { nextSlowMoment } from '../src/lib/core/sync/slow-room.ts';
import { nextLineExpiry } from './room-kept-chat.ts';

const EXPIRES = 'expiresAt';
/** An alarm this close to the expiry is the expiry's own. */
const SLACK_MS = 60 * 1000;

/** When something next happens in the room's game with the time alone, if ever. */
export const nextRoomMoment = (room: RoomState): number | undefined => {
	const moments = everyTown(room).flatMap(
		(seen) => (seen.public?.slow ? nextSlowMoment(seen) : nextAwayMoment(seen, Date.now())) ?? []
	);
	return moments.length ? Math.min(...moments) : undefined;
};

/** Rings when the room expires, or at its game's next moment when that is sooner. */
export async function setRoomAlarm(
	storage: DurableObjectStorage,
	room: RoomState,
	expires: number
): Promise<void> {
	const next = nextRoomMoment(room);
	if (!room.public?.slow && next === undefined) return storage.setAlarm(expires);
	await storage.put(EXPIRES, expires);
	const moments = [next, room.public?.slow && nextLineExpiry(storage)];
	await storage.setAlarm(Math.min(expires, ...moments.map((at) => at ?? expires)));
}

/** When the room expires, if its alarm rang before that; undefined once it has expired. */
export async function notExpired(storage: DurableObjectStorage): Promise<number | undefined> {
	const expires = await storage.get<number>(EXPIRES);
	return expires && Date.now() < expires - SLACK_MS ? expires : undefined;
}
