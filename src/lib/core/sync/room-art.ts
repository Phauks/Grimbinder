/**
 * The character art pack a Storyteller's device offers its room (Trevor, 2026-12-17: art packs
 * "loaded from a storytellers device"). The device uploads the pack's file to the room, named by
 * the SHA-256 of its text, and tells the room its name; each phone may then choose it as its
 * character art (offered only, never put on a phone: Trevor's pick, 2026-12-17). The room keeps
 * one pack and deletes it with the room.
 */
import { MAX_ART_NAME, MAX_ART_PACK_CHARS, type ArtPack } from '#lib/core/art/art-pack.ts';
import { outsideLink } from '#lib/core/text/outside-link.ts';
import type { RoomState } from './room.ts';
import { isImageHash } from './room-images.ts';

/**
 * What a player is shown of a pack that isn't on the Workshop, before they trust it (Trevor,
 * 2026-12-18: "allow users to inspect the files before they take it").
 */
export interface OwnFileFacts {
	/** The file's size in bytes. */
	bytes: number;
	/** How many pictures the file holds itself. */
	pictures: number;
	/** How many recordings a sound pack's file holds (room-sound-packs.ts); left out for others. */
	sounds?: number;
	/** The sites its linked pictures come from, loaded only once the player adds it. */
	sites: string[];
	/** The Storyteller bought it on the Workshop: it plays in this game, and nobody keeps it. */
	paid?: true;
}

/**
 * Where a file a Storyteller's device offers its room came from: `workshop` when anybody can
 * download it there, `bought` when they paid for it, and `own` otherwise.
 */
export type FileSource = 'workshop' | 'bought' | 'own';

/** What the room tells phones of its pack. */
export interface RoomArt {
	/** The SHA-256 of the pack's file text, in hex. */
	hash: string;
	name: string;
	/** Set when the pack isn't on the Workshop: the player is asked before anything loads. */
	own?: OwnFileFacts;
}

/** The most outside sites a pack's facts list. */
export const MAX_OWN_SITES = 20;
/** A host name as a link gives it: letters, digits, dots and hyphens. */
const HOST = /^[a-z0-9]([a-z0-9-]{0,62}\.)*[a-z0-9-]{1,63}$/;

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

export function isOwnFileFacts(value: unknown): value is OwnFileFacts {
	if (typeof value !== 'object' || value === null) return false;
	const { bytes, pictures, sites, paid } = value as Record<string, unknown>;
	return (
		(paid === undefined || paid === true) &&
		Number.isInteger(bytes) &&
		(bytes as number) > 0 &&
		(bytes as number) <= MAX_ROOM_ART_BYTES &&
		Number.isInteger(pictures) &&
		(pictures as number) >= 0 &&
		Array.isArray(sites) &&
		sites.length <= MAX_OWN_SITES &&
		sites.every((s) => typeof s === 'string' && s.length <= 253 && HOST.test(s))
	);
}

export function isRoomArt(value: unknown): value is RoomArt {
	if (typeof value !== 'object' || value === null) return false;
	const { hash, name, own } = value as Record<string, unknown>;
	return (
		isImageHash(hash) &&
		typeof name === 'string' &&
		name.trim().length > 0 &&
		name.length <= MAX_ART_NAME &&
		(own === undefined || isOwnFileFacts(own))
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
	const next: RoomArt = { hash: art.hash, name: art.name };
	if (art.own) {
		const { bytes, pictures, sites, paid } = art.own;
		next.own = { bytes, pictures, sites: [...sites], ...(paid ? { paid } : {}) };
	}
	if (JSON.stringify(room.art) === JSON.stringify(next)) return room;
	return { ...room, art: next };
}

/**
 * The facts a player sees of `pack` before trusting it: its size, the pictures it holds itself,
 * and the outside sites its other pictures link to (sorted, at most `MAX_OWN_SITES`).
 */
export function ownArtFacts(pack: ArtPack, bytes: number): OwnFileFacts {
	let pictures = 0;
	const sites = new Set<string>();
	for (const art of Object.values(pack.pictures)) {
		for (const picture of Object.values(art)) {
			if (typeof picture !== 'string') continue;
			if (picture.startsWith('data:')) pictures++;
			else {
				const host = outsideLink(picture)?.host.toLowerCase();
				if (host) sites.add(host);
			}
		}
	}
	return { bytes, pictures, sites: [...sites].sort().slice(0, MAX_OWN_SITES) };
}

/** How much of a picture held in the file `ownFilePreview` shows. */
const PREVIEW_PICTURE = 48;

/**
 * An own file's text as a player inspects it: laid out, with each picture held in the file cut
 * short (its data is unreadable, and a pack holds megabytes of it). The text as sent when it
 * isn't JSON.
 */
export function ownFilePreview(text: string): string {
	try {
		return JSON.stringify(
			JSON.parse(text),
			(_key, value: unknown) =>
				typeof value === 'string' && value.startsWith('data:') && value.length > PREVIEW_PICTURE
					? `${value.slice(0, PREVIEW_PICTURE)}…`
					: value,
			2
		);
	} catch {
		return text;
	}
}
