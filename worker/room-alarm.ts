/**
 * A room's one alarm. A Durable Object has a single alarm
 * (developers.cloudflare.com/durable-objects/api/alarms/), and a room with a slow game needs it
 * for two things: to be deleted once nobody has used it for long enough, and to end the day or
 * night and run players' plans on time (core/sync/slow-room.ts). Such a room keeps when it expires, so the alarm can
 * tell which of the two it rang for.
 */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { nextSlowMoment } from '../src/lib/core/sync/slow-room.ts';

const EXPIRES = 'expiresAt';
/** An alarm this close to the expiry is the expiry's own. */
const SLACK_MS = 60 * 1000;

/** Rings when the room expires, or at its slow game's next moment when that is sooner. */
export async function setRoomAlarm(
	storage: DurableObjectStorage,
	room: RoomState,
	expires: number
): Promise<void> {
	if (room.public?.slow) await storage.put(EXPIRES, expires);
	await storage.setAlarm(Math.min(expires, nextSlowMoment(room) ?? expires));
}

/** When the room expires, if its alarm rang before that; undefined once it has expired. */
export async function notExpired(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<number | undefined> {
	if (!room.public?.slow) return undefined;
	const expires = await storage.get<number>(EXPIRES);
	return expires && Date.now() < expires - SLACK_MS ? expires : undefined;
}
