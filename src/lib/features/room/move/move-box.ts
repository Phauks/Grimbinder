/**
 * What goes along when someone goes on in our app from their browser, or back (moving.svelte.ts):
 * their keys in the room and everything about its game that only this device has. Sign-ins and
 * settings stay: each of the two has its own.
 */
import { summariseSavedGame } from '#lib/core/engine/persistence.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { match } from '$app/paths';
import { AGES } from '#lib/core/ages.ts';
import type { Bringing } from '#lib/core/sync/room-move-links.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { firstOpen } from '#lib/features/account/first-open.svelte.ts';
import { termsAccepted, termsAcceptedBefore } from '#lib/features/account/guest-terms.svelte.ts';
import { acceptedRoomRules, acceptRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
import {
	fromBody,
	toBody,
	type DeviceGame,
	type GameBody
} from '#lib/features/game/sync/game-docs.ts';
import { gamesOnDevice } from '#lib/features/game/sync/games-on-device.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { mergeNotebooks, readNotebook } from '#lib/features/player/notebook.ts';
import { notebooks } from '#lib/features/player/notebook-store.svelte.ts';
import { callSettings } from '#lib/features/voice/call-settings.svelte.ts';
import { packPads, unpackPads } from '#lib/ui/scratch/scratch-store.svelte.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { hostRoom, ownHostKey, type StoredRoom } from '../host-storage.ts';
import { roomHost } from '../host.svelte.ts';
import { roomInJoinHash, roomJoinPath } from '../join-link.ts';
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

interface PlayerPart {
	key: string;
	name?: string;
	/** `keptOfRoom` and `played`, as stored. */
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

/** `game` is what this room's games are kept by (`gameKey`), not another room's. */
const isGameOf = (code: string, game: unknown): game is string =>
	game === code ||
	(typeof game === 'string' && game.startsWith(`${code}:`) && /^\d{6}:[\w-]{1,64}$/.test(game));

const isHex = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{32,128}$/.test(value);

/** A name fits the field it is typed in (PlayerNameDialog). */
const MAX_NAME = 40;

/** A page of ours, to go on at: no other site's, and nothing in its hash but this room's code. */
async function pageToOpen(code: string, path: unknown): Promise<string> {
	if (typeof path === 'string' && /^\/(?!\/)/.test(path)) {
		const url = new URL(path, location.origin);
		const ours = url.origin === location.origin && (await match(url));
		const hash = roomInJoinHash(url.hash) === code ? url.hash : '';
		if (ours) return url.pathname + url.search + hash;
	}
	return roomJoinPath(code);
}

async function packPlayer(code: string): Promise<PlayerPart> {
	const game = gameKey(code);
	const keys = [...(lastRoom() === code ? keptOfRoom() : []), ...played(game)];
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
		// Never their yes to being recorded: this side asks for its own.
		...(rules && { rules: { ...rules, recorded: undefined } }),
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
	if (!isHex(part.key) || !isGameOf(code, game)) throw new Error('Not this room’s');
	// What was taken away over there goes here too.
	for (const key of played(game)) writeStoredText(key, undefined);
	for (const key of [...keptOfRoom(), ...played(game)]) {
		if (typeof kept[key] === 'string') writeStoredText(key, kept[key]);
	}
	if (part.name && !savedPlayerName()) playerName.set(String(part.name).slice(0, MAX_NAME));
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

async function unpackHost(code: string, { room, gameId, game, slow }: HostPart): Promise<void> {
	if (room.code !== code || !isHex(room.key)) throw new Error('Not this room’s');
	if (gameId && game) {
		const read = await fromBody(game, gameId as GameId);
		// Another build's: better to stay where the game still opens.
		if (!read) throw new Error('This build can’t read the game');
		// An older copy of the same game gives way (the account keeps both sides'); no other game does.
		const here = await gamesOnDevice.read(read.saved.gameId);
		const madeAt = (one: DeviceGame) => summariseSavedGame(one.saved).createdAt;
		if (here && madeAt(here) !== madeAt(read)) throw new Error('Another game has this id');
		await gamesOnDevice.write(read);
		savedGameChanges.changed(gameId as GameId);
	}
	hostRoom.use(slow ? gameId : undefined);
	hostRoom.write(room);
}

/** What going on elsewhere brings, for the question there (Moved.svelte). */
export function bringing(roles: readonly ('host' | 'player')[]): Bringing {
	const { mic, camera, ready } = callSettings.current;
	return { mic: ready && mic, camera: ready && camera, runs: roles.includes('host') };
}

/** The room this device runs, if it is another than `code`: running one here takes its place. */
export function otherRoomHere(code: string): string | undefined {
	const here = hostRoom.read()?.code;
	return here === code ? undefined : here;
}

/**
 * Puts what `packMove` packed in place on this device: the page to go on at. Only what its person
 * said yes to is taken, `agreed` being what the question said; coming back, all of it.
 */
export async function unpackMove(
	code: string,
	text: string,
	place: string,
	agreed: Bringing = { mic: true, camera: true, runs: true }
): Promise<string> {
	const box = JSON.parse(text) as MoveBox;
	if (box.format !== FORMAT || !isHex(box.back)) throw new Error('This build can’t read it');
	const path = await pageToOpen(code, box.path);
	const beenHere = !!movedRooms.of(code);
	if (box.host && agreed.runs) await unpackHost(code, box.host);
	if (box.player) await unpackPlayer(code, box.player, beenHere);
	movedRooms.keep({ code, back: box.back, place, ...(box.player && { key: box.player.key }) });
	// In the call as they were in it there, with no set-up between.
	if (box.call) {
		const mic = box.call.mic === true && !!agreed.mic;
		const camera = box.call.camera === true && !!agreed.camera;
		callSettings.update({ mic, camera, ready: true });
	}
	// The same person on the same computer, so neither is asked again in the middle of a game.
	if (box.terms === true) termsAcceptedBefore();
	const age = Object.values(AGES).find((one) => one === box.age);
	if (age) deviceAge.say(age);
	firstOpen.later();
	return path;
}
