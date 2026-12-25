/**
 * What a room's game uses from the Workshop (Trevor, 2026-12-18: show "what dependencies and
 * items are necessary to join a room, so users can know if they may be asked to install or add
 * more to their account"). The Storyteller's device names each item at the version its game
 * plays; the public game page lists them, and each phone that lacks one asks its player to "Add
 * to Library" or "Add for this Session", on joining and whenever the Storyteller adds another.
 * Nothing reaches a player's account unless they choose it.
 */
import {
	isItemId,
	MAX_NAME,
	WORKSHOP_KINDS,
	type WorkshopKind
} from '#lib/core/workshop/workshop.ts';
import { playsWith } from '#lib/core/workshop/workshop-version.ts';
import type { RoomState } from './room.ts';

/** One Workshop item the room's game uses, at the version it plays. */
export interface RoomNeed {
	id: string;
	kind: WorkshopKind;
	name: string;
	/** The author's username, as the Workshop shows it. */
	author: string;
	version: number;
}

/** The most items a room may name: the Workshop's own limit on what an item needs, and then some. */
export const MAX_ROOM_NEEDS = 30;
/** Usernames are short; this only bounds what a room keeps. */
const MAX_AUTHOR = 40;
const MAX_VERSION = 1_000_000_000;

function readNeed(value: unknown): RoomNeed | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { id, kind, name, author, version } = value as Record<string, unknown>;
	if (!isItemId(id) || !(WORKSHOP_KINDS as readonly unknown[]).includes(kind)) return undefined;
	if (typeof name !== 'string' || !name.trim() || name.length > MAX_NAME) return undefined;
	if (typeof author !== 'string' || author.length > MAX_AUTHOR) return undefined;
	if (!Number.isInteger(version) || (version as number) < 1 || (version as number) > MAX_VERSION)
		return undefined;
	return { id, kind: kind as WorkshopKind, name: name.trim(), author, version: version as number };
}

/** The items a Storyteller's device sent, checked; undefined when anything is wrong. */
export function readRoomNeeds(value: unknown): RoomNeed[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_ROOM_NEEDS) return undefined;
	const needs: RoomNeed[] = [];
	for (const entry of value) {
		const need = readNeed(entry);
		if (!need || needs.some((n) => n.id === need.id)) return undefined;
		needs.push(need);
	}
	return needs;
}

/** The room naming `needs` (none when empty). Anything malformed changes nothing. */
export function setRoomNeeds(room: RoomState, needs: unknown): RoomState {
	const read = readRoomNeeds(needs);
	if (!read) return room;
	if (JSON.stringify(read) === JSON.stringify(room.needs ?? [])) return room;
	if (read.length === 0) {
		const { needs: _needs, ...rest } = room;
		void _needs;
		return rest;
	}
	return { ...room, needs: read };
}

/**
 * Whether a player is asked about `need`: they don't have it, or only one too old for this game, and it is neither
 * an art pack, which phones are offered as a choice of their own (room-art.ts), nor a sound pack,
 * which plays for the session once they allow the Storyteller's sounds (room-sound-packs.ts).
 * `libraryVersion` is the version in their Library, if any: one whose first number is older than
 * the game's needs the update (workshop-version.ts), and any other plays as it is.
 */
export function asksFor(need: RoomNeed, libraryVersion: number | undefined): boolean {
	if (need.kind === 'art-pack' || need.kind === 'sound-pack') return false;
	return libraryVersion === undefined || !playsWith(libraryVersion, need.version);
}
