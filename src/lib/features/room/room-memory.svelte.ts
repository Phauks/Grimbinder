/**
 * What this device remembers of the rooms it joined: its key, the player's name and the last room
 * with its table. Apart from the connection (`player.svelte.ts`), so a screen that only asks these,
 * such as Home, doesn't download what a joined room needs.
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import type { PublicRule, PublicStoryteller } from '#lib/core/sync/public-projection.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { removedProbe } from '#lib/core/sync/room-removed.ts';
import { forgetRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
import type { TravellerInPlay } from '#lib/features/player/travellers-in-play.ts';
import { heardLines } from '#lib/features/voice/heard-lines.svelte.ts';
import { readStored, readStoredText, writeStored, writeStoredText } from '#lib/ui/stored.ts';
import { movedRooms } from './move/moved-rooms.ts';
import { randomKey } from './room-socket.svelte.ts';
import { forgetRecentRoom } from './recent-rooms.ts';

const STORAGE_KEY = 'grim-games-room-player';

/**
 * This device's key as a player in room `code`: its own, or, once someone moved here from their
 * browser or our app, the one they joined with there (move/moved-rooms.ts).
 */
export function deviceKey(code: string): string {
	const brought = movedRooms.of(code)?.key;
	if (brought) return brought;
	const stored = readStored<{ key: string }>(STORAGE_KEY);
	if (stored?.key) return stored.key;
	const key = randomKey();
	writeStored(STORAGE_KEY, { key });
	return key;
}

/**
 * This phone's `removedProbe` for room `code`: its member id there is the start of its key's
 * hash, as the room works it out (worker/room.ts), so the room can say it removed this phone.
 */
export async function thisPhonesRemovedProbe(code: string): Promise<string> {
	return removedProbe(code, (await sha256Hex(deviceKey(code))).slice(0, 24));
}

/** The last name this phone asked for, to fill the field next time. */
const NAME_KEY = 'grim-games-room-name';

/**
 * This phone's player name, set in the Profile (Trevor, 2026-10-28: "Profile should also be
 * where you set your player name") or in a room. A room this phone joins without a name there
 * is given it at once.
 */
class PlayerName {
	current = $state(readStored<string>(NAME_KEY) ?? '');

	set(name: string): void {
		this.current = name;
		writeStored(NAME_KEY, name);
	}
}

export const playerName = new PlayerName();

/** The name this phone last gave a room, for its initials where no room says it. */
export function savedPlayerName(): string {
	return playerName.current;
}

/** The room this phone last joined, so /play's Room tab opens it again (Trevor, 2026-10-19). */
const LAST_ROOM_KEY = 'grim-games-room-last';

/** What `/play` opens at, as stored: brought along when its person goes on in our app (move/). */
export const keptOfRoom = (): readonly string[] => [LAST_ROOM_KEY, TABLE_KEY];

export function lastRoom(): string | undefined {
	return readStoredText(LAST_ROOM_KEY);
}

export function setLastRoom(code: string): void {
	writeStoredText(LAST_ROOM_KEY, code);
}

/**
 * What /play shows from the room this phone last joined (Trevor, 2026-10-19): who runs the
 * game, and the Travellers the town knows are in play. Kept on the device with the room's
 * code, and forgotten with the room.
 */
const TABLE_KEY = 'grim-games-room-table';

export interface RoomTable {
	storyteller?: string;
	/** The Storyteller's avatar, laurel and picture, for their profile (Trevor, 2026-10-31). */
	storytellerLook?: PublicStoryteller;
	travellers?: TravellerInPlay[];
	/** The game mode and special rules, for the Script tab (Trevor, 2026-10-24). */
	rules?: PublicRule[];
	/** The room's game, so notes and guesses follow the game even offline (`gameKey`). */
	gameId?: string;
	/** The town they have a seat in, from 0, in a game with several (plan M246). */
	town?: number;
	/**
	 * Seats taking characters from the bag (Travellers the town knows about left out), so the
	 * Script tab's Players breakdown shows the table's column (Trevor, 2026-10-26).
	 */
	players?: number;
	/** The Fabled and Loric in play, for their setup change in the Players counts (Trevor, 2026-10-27). */
	ruleCharacters?: string[];
}

function storedTable(code: string | undefined): RoomTable {
	const stored = readStored<RoomTable & { code: string }>(TABLE_KEY);
	if (!code || stored?.code !== code) return {};
	return {
		storyteller: stored.storyteller,
		storytellerLook: stored.storytellerLook,
		travellers: stored.travellers,
		rules: stored.rules,
		gameId: stored.gameId,
		town: stored.town,
		players: stored.players,
		ruleCharacters: stored.ruleCharacters
	};
}

/** The last room's table, while it is remembered. */
export const roomTable = $state<RoomTable>(storedTable(lastRoom()));

/**
 * Where a phone keeps what it writes for one game in room `code` (its guesses and seat notes):
 * per game, so a new game in the same room starts clean (Trevor, 2026-10-25). Before the room
 * has said which game it is, the room's code alone.
 */
export function gameKey(code: string): string {
	return code === lastRoom() && roomTable.gameId ? `${code}:${roomTable.gameId}` : code;
}

/** The game whose notes a player writes: with several towns, one for all of them. */
export const notesOf = (view: Pick<PlayerView, 'gameId' | 'place'>): string | undefined =>
	view.place?.notes ?? view.gameId;

/** The notebook of that game (features/player/notebook.ts). */
export const gameNotesKey = (code: string): string => `game:${gameKey(code)}`;

export function setTable(code: string, table: RoomTable): void {
	if (JSON.stringify(table) === JSON.stringify($state.snapshot(roomTable))) return;
	roomTable.storyteller = table.storyteller;
	roomTable.storytellerLook = table.storytellerLook;
	roomTable.travellers = table.travellers;
	roomTable.rules = table.rules;
	roomTable.gameId = table.gameId;
	roomTable.town = table.town;
	roomTable.players = table.players;
	roomTable.ruleCharacters = table.ruleCharacters;
	const empty =
		!table.storyteller &&
		!table.storytellerLook &&
		!table.travellers?.length &&
		!table.rules?.length &&
		!table.gameId &&
		!table.players &&
		!table.ruleCharacters?.length;
	writeStored(TABLE_KEY, empty ? undefined : { code, ...table });
}

/**
 * Stops following the last room on /play, but keeps it in Your games to join again: the phone
 * opened another script from a link or an offline code (Trevor, 2026-10-27: a scanned Fall of
 * Rome turned into the last room's Bad Blood once that room reconnected).
 */
export function leaveLastRoom(): void {
	const code = lastRoom();
	if (!code) return;
	heardLines.leave(code);
	writeStoredText(LAST_ROOM_KEY, undefined);
	setTable(code, {});
}

/** Forgets the last room when it is `code` (it closed, or refused this phone). */
export function forgetRoom(code: string): void {
	forgetRecentRoom(code);
	forgetRoomRules(code);
	heardLines.leave(code);
	movedRooms.forget(code);
	if (lastRoom() !== code) return;
	writeStoredText(LAST_ROOM_KEY, undefined);
	setTable(code, {});
}
