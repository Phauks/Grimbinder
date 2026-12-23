/**
 * The sound packs a Storyteller's device sends its room (Trevor, 2026-12-22, "Build both"), so
 * the players' phones and the Public Town play the pack's own recordings instead of the app's
 * defaults. Each pack's file is uploaded to the room, named by the SHA-256 of its text, and the
 * room is told which it now has; it keeps those alone and deletes them with the room. A phone
 * loads them for as long as it is in the room, and asks its player first about one that isn't on
 * the Workshop (own-files.ts).
 */
import {
	MAX_PACK_SOUNDS,
	MAX_SOUND_PACK_CHARS,
	MAX_SOUND_PACK_NAME,
	parsePackSoundId,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';
import { MOMENT_GROUPS, packSoundId, type SoundMoment } from '#lib/core/sound/soundboard.ts';
import { isImageHash } from './room-images.ts';
import type { RoomState } from './room.ts';

/** What a player is shown of a pack that isn't on the Workshop, before they trust it. */
export interface OwnSoundFacts {
	/** The file's size in bytes. */
	bytes: number;
	/** How many recordings the file holds. */
	sounds: number;
	/** The Storyteller bought it on the Workshop: it plays in this game, and nobody keeps it. */
	paid?: true;
}

/** What the room tells its devices of one pack. */
export interface RoomSoundPack {
	/** The SHA-256 of the pack's file text, in hex. */
	hash: string;
	/** The pack's own id, which its sounds' ids name (`pack:<id>:<sound>`). */
	id: string;
	name: string;
	/** Set when the pack isn't on the Workshop: the player is asked before anything loads. */
	own?: OwnSoundFacts;
}

/** The most packs a room keeps: a game's moments seldom mix more than one or two. */
export const MAX_ROOM_SOUND_PACKS = 4;
/** The largest pack a room takes, in bytes of its text: a pack's own limit. */
export const MAX_ROOM_SOUND_PACK_BYTES = MAX_SOUND_PACK_CHARS;

/** Where a room's pack is uploaded and loaded: in the path, never a query string. */
export function roomSoundPackPath(code: string, hash: string): string {
	return `/api/room/${code}/sounds/${hash}`;
}

/** The room code and pack a path names, or undefined for any other path. */
export function parseRoomSoundPackPath(
	pathname: string
): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/sounds\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}

const wholeUpTo = (value: unknown, max: number): value is number =>
	Number.isInteger(value) && (value as number) > 0 && (value as number) <= max;

function readPack(value: unknown): RoomSoundPack | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { hash, id, name, own } = value as Record<string, unknown>;
	if (!isImageHash(hash)) return undefined;
	if (typeof id !== 'string' || !parsePackSoundId(packSoundId(id, 'any'))) return undefined;
	if (typeof name !== 'string' || !name.trim() || name.length > MAX_SOUND_PACK_NAME)
		return undefined;
	if (own === undefined) return { hash, id, name };
	if (typeof own !== 'object' || own === null) return undefined;
	const { bytes, sounds, paid } = own as Record<string, unknown>;
	if (paid !== undefined && paid !== true) return undefined;
	if (!wholeUpTo(bytes, MAX_ROOM_SOUND_PACK_BYTES) || !wholeUpTo(sounds, MAX_PACK_SOUNDS))
		return undefined;
	return { hash, id, name, own: { bytes, sounds, ...(paid ? { paid } : {}) } };
}

/** The room with these packs (none when empty). Anything malformed changes nothing. */
export function setRoomSoundPacks(room: RoomState, value: unknown): RoomState {
	if (!Array.isArray(value) || value.length > MAX_ROOM_SOUND_PACKS) return room;
	const packs: RoomSoundPack[] = [];
	for (const entry of value) {
		const pack = readPack(entry);
		if (!pack || packs.some((p) => p.hash === pack.hash || p.id === pack.id)) return room;
		packs.push(pack);
	}
	if (JSON.stringify(packs) === JSON.stringify(room.soundPacks ?? [])) return room;
	if (packs.length) return { ...room, soundPacks: packs };
	const { soundPacks: _packs, ...rest } = room;
	void _packs;
	return rest;
}

/** The facts a player sees of `pack` before trusting it. */
export function ownSoundFacts(pack: SoundPack, bytes: number): OwnSoundFacts {
	return { bytes, sounds: pack.sounds.length };
}

/**
 * The packs, by id, whose sounds play in the room, as Settings > Sound has them: the moments'
 * and, in `music`, those of day and night sound. The app's own sounds (a button, a notification) play on the device that chose them.
 */
export function packsPlayed(
	momentSounds: Record<SoundMoment, string>,
	music: readonly string[] = []
): string[] {
	const moments = [...MOMENT_GROUPS.everyone, ...MOMENT_GROUPS.player];
	const ids = [...moments.map((moment) => momentSounds[moment]), ...music].flatMap(
		(id) => parsePackSoundId(id)?.pack ?? []
	);
	return [...new Set(ids)];
}
