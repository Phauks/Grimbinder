/**
 * What goes along when someone goes on in our app from their browser, or back (moving.svelte.ts):
 * their keys in the room and everything about its game that only this device has. Sign-ins and
 * settings stay: each of the two has its own.
 */
import type { GameId } from '#lib/core/model/index.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { firstOpen } from '#lib/features/account/first-open.svelte.ts';
import { termsAccepted, termsAcceptedBefore } from '#lib/features/account/guest-terms.svelte.ts';
import { acceptedRoomRules, acceptRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
import { fromBody, toBody, type GameBody } from '#lib/features/game/sync/game-docs.ts';
import { gamesOnDevice } from '#lib/features/game/sync/games-on-device.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { mergeNotebooks, readNotebook } from '#lib/features/player/notebook.ts';
import { notebooks } from '#lib/features/player/notebook-store.svelte.ts';
import { callSettings } from '#lib/features/voice/call-settings.svelte.ts';
import { packPads, unpackPads } from '#lib/ui/scratch/scratch-store.svelte.ts';
import { readStored, readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { hostRoom, ownHostKey, type StoredRoom } from '../host-storage.ts';
import { roomHost } from '../host.svelte.ts';
import { rememberRoom } from '../recent-rooms.ts';
import {
	deviceKey,
	gameKey,
	keptOfRoom,
	lastRoom,
	playerName,
	savedPlayerName
} from '../room-memory.svelte.ts';
import { movedRooms } from './moved-rooms.ts';

/** Raised when the shape changes: the two sides may run different builds. */
const FORMAT = 1;

/** What a player keeps of one game (scripts/lib/stored-keys.ts). */
const played = (game: string): string[] => [
	`grim-games:play:counted:${game}`,
	`grim-games:play:guesses:${game}`,
	`grim-games:play:reminders:${game}`,
	`grim-games:play:seat-notes:${game}`,
	`grim-games:play:self:${game}`,
	`grim-games:play:tokens:${game}`,
	`grim-games:play:town:${game}`
];
/** Kept for one room at a time, with its code inside: what they agreed to about its call. */
const OF_ROOM = ['grim-games:call-on-host:v1'];

interface PlayerPart {
	key: string;
	name?: string;
	/** `keptOfRoom`, `played` and `OF_ROOM`, as stored. */
	kept: Record<string, string>;
	/** The end of the `played` keys. */
	game: string;
	rules?: NonNullable<ReturnType<typeof acceptedRoomRules>>;
	notebook?: unknown;
	pads?: unknown[];
}

interface HostPart {
	room: StoredRoom;
	/** The game on the board; none in a room before its game. */
	gameId?: string;
	game?: GameBody;
	/** The room is this slow game's own. */
	slow?: boolean;
}

export interface MoveBox {
	format: typeof FORMAT;
	back: string;
	/** The page to go on at. */
	path: string;
	/** Their microphone and camera, on or off, once they set up a call there. */
	call?: { mic: boolean; camera: boolean };
	/** They accepted the Terms and privacy policy there, and said they are at least `age`. */
	terms: boolean;
	age?: number;
	player?: PlayerPart;
	host?: HostPart;
}

const notebookKey = (game: string) => `game:${game}`;
const padsBase = (game: string) => `player:${notebookKey(game)}`;

function ofRoom(code: string): string[] {
	return OF_ROOM.filter((key) => readStored<{ code?: unknown }>(key)?.code === code);
}

async function packPlayer(code: string): Promise<PlayerPart> {
	const game = gameKey(code);
	const keys = [...(lastRoom() === code ? keptOfRoom() : []), ...played(game), ...ofRoom(code)];
	const kept = keys.flatMap((key) => {
		const text = readStoredText(key);
		return text === undefined ? [] : [[key, text] as const];
	});
	const rules = acceptedRoomRules(code);
	const name = savedPlayerName();
	return {
		key: deviceKey(code),
		...(name && { name }),
		kept: Object.fromEntries(kept),
		game,
		...(rules && { rules }),
		notebook: await notebooks.of(notebookKey(game)),
		pads: await packPads(padsBase(game))
	};
}

async function packHost(): Promise<HostPart | undefined> {
	const room = hostRoom.read();
	if (!room) return undefined;
	const open = roomHost().table.game;
	if (!open) return { room };
	await open.save();
	const { gameId } = open.game;
	const saved = await gamesOnDevice.read(gameId);
	if (!saved) return { room };
	return { room, gameId, game: await toBody(saved), slow: hostRoom.slowGame === gameId };
}

export async function packMove(
	code: string,
	roles: readonly ('host' | 'player')[],
	back: string,
	path: string
): Promise<string> {
	const { mic, camera, ready } = callSettings.current;
	const box: MoveBox = {
		format: FORMAT,
		back,
		path,
		...(ready && { call: { mic, camera } }),
		terms: termsAccepted(),
		...(deviceAge.said && { age: deviceAge.said }),
		...(roles.includes('player') && { player: await packPlayer(code) }),
		...(roles.includes('host') && { host: await packHost() })
	};
	return JSON.stringify(box);
}

/** This device's keys in room `code`, for the room to know who asks for their place back. */
export function keysIn(code: string): string[] {
	const { host } = ownHostKey(code);
	return [...(host ? [host] : []), deviceKey(code)];
}

async function unpackPlayer(code: string, part: PlayerPart, beenHere: boolean): Promise<void> {
	const { game, kept } = part;
	// What was taken away over there goes here too.
	for (const key of played(game)) writeStoredText(key, undefined);
	for (const key of [...keptOfRoom(), ...played(game), ...OF_ROOM]) {
		if (typeof kept[key] === 'string') writeStoredText(key, kept[key]);
	}
	if (part.name && !savedPlayerName()) playerName.set(part.name);
	if (part.rules) acceptRoomRules(code, part.rules);
	rememberRoom(code);
	const theirs = readNotebook(part.notebook);
	if (theirs?.scriptKey === notebookKey(game)) {
		const mine = await notebooks.of(theirs.scriptKey);
		// Back where they came from: what they left here is where the other side started.
		const base = beenHere ? mine : undefined;
		await notebooks.show(mine ? mergeNotebooks(base, mine, theirs) : theirs, mine);
	}
	await unpackPads(padsBase(game), part.pads);
}

async function unpackHost({ room, gameId, game, slow }: HostPart): Promise<void> {
	if (gameId && game) {
		const read = await fromBody(game, gameId as GameId);
		// Another build's: better to stay where the game still opens.
		if (!read) throw new Error('This build can’t read the game');
		await gamesOnDevice.write(read);
		savedGameChanges.changed(gameId as GameId);
	}
	hostRoom.use(slow ? gameId : undefined);
	hostRoom.write(room);
}

/** Puts what `packMove` packed in place on this device: the page to go on at. */
export async function unpackMove(code: string, text: string): Promise<string | undefined> {
	const box = JSON.parse(text) as MoveBox;
	if (box.format !== FORMAT) return undefined;
	const beenHere = !!movedRooms.of(code);
	if (box.host) await unpackHost(box.host);
	if (box.player) await unpackPlayer(code, box.player, beenHere);
	movedRooms.keep({ code, back: box.back, ...(box.player && { key: box.player.key }) });
	// In the call as they were in it there, with no set-up between.
	if (box.call) callSettings.update({ ...box.call, ready: true });
	// The same person on the same computer, so neither is asked again in the middle of a game.
	if (box.terms) termsAcceptedBefore();
	if (box.age) deviceAge.say(box.age);
	firstOpen.later();
	return box.path;
}
