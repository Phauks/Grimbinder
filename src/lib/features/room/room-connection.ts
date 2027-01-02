/**
 * One connection per room on this phone, shared by everything that shows it: /play's Room
 * and Grim tabs, and the Join game page. The socket closes when the last of them lets go.
 */
import { ownHostKey } from './host-storage.ts';
import { sayToRoom } from './say-to-room.ts';
import { RoomPlayer } from './player.svelte.ts';
import { roomNow } from './room-now.svelte.ts';
import { deviceKey, forgetRoom } from './room-memory.svelte.ts';

const open = new Map<string, { player: RoomPlayer; users: number }>();

/** A tab or page that lets go and is replaced at once (Room to Grim) keeps the same socket. */
const LINGER_MS = 1000;

export function useRoom(code: string): RoomPlayer {
	const entry = open.get(code) ?? { player: new RoomPlayer(code), users: 0 };
	entry.users++;
	open.set(code, entry);
	return entry.player;
}

export function releaseRoom(player: RoomPlayer): void {
	const entry = open.get(player.code);
	if (!entry || entry.player !== player) return;
	if (--entry.users > 0) return;
	setTimeout(() => {
		if (entry.users > 0 || open.get(player.code) !== entry) return;
		open.delete(player.code);
		player.stop();
	}, LINGER_MS);
}

/**
 * Lets go of a room's connection now, for every screen that shows it: one the room turned away
 * (its rules weren't accepted yet) is opened again, with what was accepted, by the next useRoom.
 */
export function dropRoom(player: RoomPlayer): void {
	if (open.get(player.code)?.player !== player) return;
	open.delete(player.code);
	player.stop();
}

/**
 * Leaves room `code` for good (Trevor, 2026-11-16: "a way to leave the game if they don't want
 * to be in it", so they don't stay on as a spectator): the room drops this phone, its seat
 * and its vote, and the phone forgets the room. Its code joins it again as a new phone.
 * Resolves false when the room couldn't be reached; the phone forgets it all the same.
 */
export async function leaveRoom(code: string): Promise<boolean> {
	const entry = open.get(code);
	let left = !!entry?.player.leave();
	if (!left) left = await leaveFromAfar(code);
	if (entry && open.get(code) === entry) {
		open.delete(code);
		entry.player.stop();
	}
	forgetRoom(code);
	roomNow.end(code);
	return left;
}

/** Says hello to the room only to leave it, from a screen with no connection to it. */
function leaveFromAfar(code: string): Promise<boolean> {
	return sayToRoom(
		code,
		{ role: 'player', key: deviceKey(code), ...ownHostKey(code) },
		{ type: 'leave' }
	);
}
