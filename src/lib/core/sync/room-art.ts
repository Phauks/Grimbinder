/**
 * The character art pack a Storyteller's device offers its room (Trevor, 2026-12-17: art packs
 * "loaded from a storytellers device"). The device uploads the pack's file to the room, named by
 * the SHA-256 of its text, and tells the room its name; each phone may then choose it as its
 * character art (offered only, never put on a phone: Trevor's pick, 2026-12-17). The room keeps
 * one pack and deletes it with the room.
 */
import { MAX_ART_NAME, MAX_ART_PACK_CHARS } from '#lib/core/art/art-pack.ts';
import type { RoomState } from './room.ts';
import { isImageHash } from './room-images.ts';

/** What the room tells phones of its pack. */
export interface RoomArt {
	/** The SHA-256 of the pack's file text, in hex. */
	hash: string;
	name: string;
}

/**
 * The largest pack a room takes, in bytes of its text: a pack's own limit, which keeps it one
 * stored value under Cloudflare's 2 MB.
 */
export const MAX_ROOM_ART_BYTES = MAX_ART_PACK_CHARS;

/** Where a room's pack is uploaded and loaded: in the path, never a query string. */
export function roomArtPath(code: string, hash: string): string {
	return `/api/room/${code}/art/${hash}`;
}

/** The room code and pack a path names, or undefined for any other path. */
export function parseRoomArtPath(pathname: string): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/art\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}

export function isRoomArt(value: unknown): value is RoomArt {
	if (typeof value !== 'object' || value === null) return false;
	const { hash, name } = value as Record<string, unknown>;
	return (
		isImageHash(hash) &&
		typeof name === 'string' &&
		name.trim().length > 0 &&
		name.length <= MAX_ART_NAME
	);
}

/** The room offering `art`, or no pack (`undefined`). Anything malformed changes nothing. */
export function setRoomArt(room: RoomState, art: unknown): RoomState {
	if (art === undefined || art === null) {
		if (!room.art) return room;
		const { art: _art, ...rest } = room;
		void _art;
		return rest;
	}
	if (!isRoomArt(art)) return room;
	if (room.art?.hash === art.hash && room.art.name === art.name) return room;
	return { ...room, art: { hash: art.hash, name: art.name } };
}
