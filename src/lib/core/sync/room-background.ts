/**
 * The layered background the Storyteller's board shows (core/backgrounds/layers.ts, M201), for
 * every grim in its room: the look they share names it (PublicLook), and each device loads it
 * once, since it may hold pictures. The Storyteller's device uploads it, named by the SHA-256 of
 * its text; the room keeps one and deletes it with the room.
 */
import { readLayers, type Layer } from '#lib/core/backgrounds/layers.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { MAX_FILE } from '#lib/core/workshop/workshop.ts';

/** The largest background a room takes, in bytes: any the Workshop does. */
export const MAX_ROOM_BACKGROUND_BYTES = MAX_FILE;

/** A room's background as its file's text. */
export const roomBackgroundText = (layers: readonly Layer[]): string => JSON.stringify({ layers });

/** The layers in a room's background file; undefined when this build can't draw them. */
export function readRoomBackground(json: unknown): Layer[] | undefined {
	const read = isObject(json) ? readLayers(json.layers) : undefined;
	return read?.ok ? read.layers : undefined;
}

/** Where a room's background is uploaded and loaded: in the path, never a query string. */
export function roomBackgroundPath(code: string, hash: string): string {
	return `/api/room/${code}/background/${hash}`;
}

/** Where the background of one of the room's places is (plan M231, `VoiceRoom.look`), as its own. */
export function placeLookPath(code: string, hash: string): string {
	return `/api/room/${code}/place/${hash}`;
}

/** The room code and background a place's path names, or undefined for any other path. */
export function parsePlaceLookPath(pathname: string): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/place\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}

/** The room code and background a path names, or undefined for any other path. */
export function parseRoomBackgroundPath(
	pathname: string
): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/background\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}
