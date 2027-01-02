/**
 * A room whose game isn't finished rests once it would have been deleted (core/sync/
 * unfinished-game.ts): the game stays for whoever comes back to it, and everything else the room
 * holds goes. What may stay is listed here, so whatever a room stores from now on is deleted
 * unless someone decides that it is part of the game.
 *
 * While it rests the room is under a key of its own, so everything that asks for it hears that no
 * such room is open. Only a device that was in the game wakes it: in 30 days a code gets around.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { ClientMessage, RoomState } from '../src/lib/core/sync/room.ts';
import { MAX_GAME_TOWNS } from '../src/lib/core/sync/room-game-towns.ts';
import { probeNames } from '../src/lib/core/sync/room-removed.ts';
import { loadRoomState } from '../src/lib/core/sync/room-state.ts';
import { atRest, UNFINISHED_MS } from '../src/lib/core/sync/unfinished-game.ts';
import { townPrefix } from './town-context.ts';
import { LEFT_AT } from './room-away.ts';
import { dropAvatarPicture } from './room-image-store.ts';
import { forgetChat } from './room-kept-chat.ts';
import { LISTING_KEY, WAS_LISTED_KEY } from './room-listing.ts';
import { holdsHostKey } from './room-waiting.ts';

const RESTING = 'resting';
/** The room was opened once its people were told that an unfinished game stays. */
export const KEEPS_GAME = 'keeps-game';

interface Resting {
	room: RoomState;
	/** When anyone last used it. */
	usedAt: number;
}

/** The keys that stay, and, ending in `:`, every key that begins so. In order, as storage is. */
const STAYS = [
	// The packs and background the board shows, each with its further parts.
	'art',
	'art:',
	'background',
	'background:',
	'clock',
	'clock:',
	'code',
	// How many games the room had, for the admins' count.
	'games-run',
	// The board's pictures; people's own go first.
	'image:',
	'images',
	KEEPS_GAME,
	// The game's start, for its line in the admins' history as it ends (room-ledger.ts).
	'ledger-game',
	LEFT_AT,
	RESTING,
	'script',
	'sounds:',
	// The open table, with everyone's hand.
	'table:',
	// What another town's game has of these (town-context.ts).
	...Array.from({ length: MAX_GAME_TOWNS - 1 }, (_, i) => townPrefix(i + 1)).flatMap((town) => [
		`${town}ledger-game`,
		`${town}script`
	]),
	WAS_LISTED_KEY
];

/** The first key after `key` itself, or after every key that begins with it. */
const after = (key: string) => (key.endsWith(':') ? `${key.slice(0, -1)};` : `${key}\0`);

/** Read and deleted this many at a time: what a key holds is read with it. */
const AT_ONCE = 32;

/**
 * Deletes every key that isn't in `STAYS`, reading none that is: a table's pictures together are
 * more than the object's memory should hold.
 */
async function dropTheRest(storage: DurableObjectStorage): Promise<void> {
	for (const [i, end] of [...STAYS, undefined].entries()) {
		const start = i ? after(STAYS[i - 1]) : undefined;
		const between = { ...(start && { start }), ...(end && { end }), limit: AT_ONCE };
		for (;;) {
			const keys = [...(await storage.list(between)).keys()];
			if (keys.length) await storage.delete(keys);
			if (keys.length < AT_ONCE) break;
		}
	}
}

/** The room as it rests, if it does. */
export const resting = (storage: DurableObjectStorage): Promise<Resting | undefined> =>
	storage.get<Resting>(RESTING);

/** Whether a resting room has been kept for as long as it may be. */
export const restedEnough = ({ usedAt }: Resting): boolean => Date.now() >= usedAt + UNFINISHED_MS;

/** Lets go of all but the game, and sets the room's alarm for when that goes too. */
export async function rest(
	ctx: DurableObjectState,
	room: RoomState,
	usedAt: number
): Promise<void> {
	const { storage } = ctx;
	// First, so a room cut off half way through goes on with it as its alarm rings again.
	await storage.put(RESTING, { room: atRest(room), usedAt } satisfies Resting);
	if ((await storage.get(LISTING_KEY)) !== undefined) await storage.put(WAS_LISTED_KEY, true);
	// A device that was left open in the room, and let go as it rests, wasn't playing since.
	await storage.put(LEFT_AT, Math.max((await storage.get<number>(LEFT_AT)) ?? 0, usedAt));
	forgetChat({ ctx });
	const own = Object.entries((await storage.get<Record<string, string>>('avatars')) ?? {});
	for (const [memberId, hash] of own) await dropAvatarPicture(storage, hash, memberId);
	await dropTheRest(storage);
	await storage.setAlarm(usedAt + UNFINISHED_MS);
}

/** Opens a resting room again for a device that was in its game, as it says hello. */
export async function wakeFor(
	storage: DurableObjectStorage,
	message: ClientMessage
): Promise<boolean> {
	if (message.type !== 'hello' || typeof message.key !== 'string') return false;
	const room = loadRoomState((await resting(storage))?.room);
	if (!room) return false;
	const hash = await sha256Hex(message.key);
	const runs =
		message.role === 'host' ? hash === room.hostKeyHash : await holdsHostKey(room, message.host);
	const plays =
		message.role === 'player' && room.members.some((m) => m.memberId === hash.slice(0, 24));
	// Someone else may have woken it while this key was looked at.
	if ((!runs && !plays) || !(await storage.delete(RESTING))) return false;
	await storage.put('room', room);
	return true;
}

/** The resting room, for a device that was in its game and asks what the code opens. */
export async function restingFor(
	storage: DurableObjectStorage,
	code: string,
	probe: string | null
): Promise<RoomState | undefined> {
	const room = loadRoomState((await resting(storage))?.room);
	return room && (await probeNames(room.members, code, probe)) ? room : undefined;
}
