/** What a live room (room.ts) and the routes to it use of the Worker's bindings. */
import type { DiscordEnv } from './discord/group-posts.ts';
import type { FriendBook } from './friends/book.ts';
import type { LiveGameIndex } from './live-games.ts';
import type { PushEnv } from './push.ts';
import type { RoomLedgerEnv } from './room-ledger.ts';
import type { MaintenanceEnv } from './room-maintenance.ts';
import type { VoiceEnv } from './room-voice.ts';
import type { Room } from './room.ts';
import type { DataBinding } from './shared-data.ts';

export interface RoomEnv extends PushEnv, RoomLedgerEnv, VoiceEnv, DiscordEnv, MaintenanceEnv {
	ROOMS: DurableObjectNamespace<Room>;
	ROOM_JOINS: RateLimit;
	ROOM_CREATES: RateLimit;
	/** Per-address limit on the files of a table opened from one (room-table.ts). */
	TABLE_PICTURES: RateLimit;
	/** The open rooms' codes, for the admins' Live games (plan J31). */
	LIVE_GAMES: DurableObjectNamespace<LiveGameIndex>;
	/** Friend books, where a finished game's players remember each other (plan F3). */
	FRIEND_BOOKS: DurableObjectNamespace<FriendBook>;
	DATA?: DataBinding;
}
