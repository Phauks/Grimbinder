/**
 * The files a room keeps beside its state, served from the room's own paths: its pictures
 * (core/sync/room-images.ts), the Storyteller's art and sound packs (core/sync/room-art.ts,
 * core/sync/room-sound-packs.ts), nomination clock (core/sync/room-clock.ts), layered background
 * (core/sync/room-background.ts) and the game's script file (core/sync/own-files.ts).
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { Script } from '../src/lib/core/data/types.ts';
import {
	ownScriptFacts,
	parseRoomScriptPath,
	scriptFileText,
	type RoomScriptFile
} from '../src/lib/core/sync/own-files.ts';
import type { ScriptView } from '../src/lib/core/sync/room-protocol.ts';
import type { PictureState } from '../src/lib/core/protocol/pictures/picture-check.ts';
import { parseRoomArtPath } from '../src/lib/core/sync/room-art.ts';
import {
	parsePlaceLookPath,
	parseRoomBackgroundPath
} from '../src/lib/core/sync/room-background.ts';
import { parseRoomClockPath } from '../src/lib/core/sync/room-clock.ts';
import { parseRoomSoundPackPath } from '../src/lib/core/sync/room-sound-packs.ts';
import { parseRoomImagePath } from '../src/lib/core/sync/room-images.ts';
import { relayedScript, type RoomState } from '../src/lib/core/sync/room.ts';
import {
	roomArt,
	roomBackground,
	roomClock,
	roomPlaceLook,
	roomSoundPack
} from './room-pack-store.ts';
import { roomImage } from './room-image-store.ts';

/** The answer for a request to one of the room's files; undefined for any other path. */
export function roomFile(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	touch: () => Promise<void>,
	/** Whether others may see a picture (worker/pictures/). */
	checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
): Promise<Response> | undefined {
	const { pathname } = new URL(request.url);
	const image = parseRoomImagePath(pathname);
	if (image) return roomImage(storage, request, room, image.hash, touch, checked);
	const art = parseRoomArtPath(pathname);
	if (art) return roomArt(storage, request, room, art.hash, touch);
	const sounds = parseRoomSoundPackPath(pathname);
	if (sounds) return roomSoundPack(storage, request, room, sounds.hash, touch);
	const clock = parseRoomClockPath(pathname);
	if (clock) return roomClock(storage, request, room, clock.hash, touch);
	const background = parseRoomBackgroundPath(pathname);
	if (background) return roomBackground(storage, request, room, background.hash, touch, checked);
	const place = parsePlaceLookPath(pathname);
	if (place) return roomPlaceLook(storage, request, room, place.hash, touch, checked);
	const script = parseRoomScriptPath(pathname);
	if (script) return roomScript(storage, request, room, script.hash);
	return undefined;
}

/** The script's file checksum and, when it holds the Storyteller's own, its facts. */
async function roomScriptFile(script: Script): Promise<RoomScriptFile> {
	const bytes = new TextEncoder().encode(scriptFileText(script));
	const own = ownScriptFacts(script, bytes.length);
	return { hash: await sha256Hex(bytes), ...(own ? { own } : {}) };
}

/** What the room keeps and sends of the script the Storyteller's device sent. */
export async function roomScriptView(sent: Script): Promise<ScriptView> {
	const script = relayedScript(sent);
	return { type: 'script', script, file: await roomScriptFile(script) };
}

/**
 * The game's script as a file, for a player to inspect before trusting it: only by the
 * checksum the room lists, and only while it is the room's script.
 */
async function roomScript(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string
): Promise<Response> {
	if (!room) return new Response('No such room', { status: 404 });
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
	const view = await storage.get<ScriptView>('script');
	if (!view || view.file?.hash !== hash) return new Response('No such script', { status: 404 });
	return new Response(scriptFileText(view.script), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'private, max-age=86400, immutable',
			'X-Content-Type-Options': 'nosniff'
		}
	});
}
