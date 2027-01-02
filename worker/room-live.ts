/** What the room object (room.ts) lends the modules that act on what a device says. */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { RoomEnv } from './room-env.ts';

export interface LiveRoom {
	/** The room itself, behind one of its towns (room-game-towns.ts). */
	readonly whole?: LiveRoom;
	readonly ctx: DurableObjectState;
	readonly env: RoomEnv;
	/** The room as it is stored now. Read it again after waiting on anything but its storage. */
	load(): Promise<RoomState | undefined>;
	/** Stores the room and sends every device its updated view. */
	save(room: RoomState): Promise<void>;
	/** Deletes the room and closes every device's connection to it. */
	close(): Promise<void>;
	/** The game's Pro follows who is playing (room-pro.ts), in the background. */
	followPro(): void;
	/** Chat was turned off, so a slow game's kept Storyteller chat goes too. */
	chatOff(): Promise<void>;
}
