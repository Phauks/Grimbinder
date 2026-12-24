/**
 * What a player answered about a room's Workshop needs and own files (room-needs.svelte.ts).
 * Apart from it, so Home and a player's screens don't download the whole Library to know.
 */
import type { OwnFile } from '#lib/core/sync/own-files.ts';
import type { RoomArt } from '#lib/core/sync/room-art.ts';
import type { RoomNeed } from '#lib/core/sync/room-needs.ts';

/**
 * Answered items, as `<room code>:<item id>`, and trusted own files, as `<room code>:own:<hash>`,
 * for as long as this tab is open.
 */
const KEY = 'grim-games:room-needs:answered';

function readAnswered(): string[] {
	try {
		const stored = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
		return Array.isArray(stored) ? stored.filter((s): s is string => typeof s === 'string') : [];
	} catch {
		return [];
	}
}

let answered = $state.raw<readonly string[]>(
	typeof sessionStorage === 'undefined' ? [] : readAnswered()
);

function answer(code: string, needs: readonly RoomNeed[], own: readonly OwnFile[] = []): void {
	const keys = [...needs.map((n) => `${code}:${n.id}`), ...own.map((f) => ownKey(code, f.hash))];
	answered = [...new Set([...answered, ...keys])];
	try {
		sessionStorage.setItem(KEY, JSON.stringify(answered));
	} catch {
		// Storage blocked: the answers hold until the page reloads.
	}
}

/** Whether this player answered about item `id` in room `code`. */
export const answeredNeed = (code: string, id: string): boolean =>
	answered.includes(`${code}:${id}`);

const ownKey = (code: string, hash: string) => `${code}:own:${hash}`;

/**
 * The Storyteller's own files (not on the Workshop) that room `code` offers and this player
 * hasn't trusted yet (Trevor, 2026-12-18: "make sure the user gives special consent").
 */
export function untrusted(code: string, files: readonly OwnFile[] | undefined): OwnFile[] {
	return (files ?? []).filter((f) => !answered.includes(ownKey(code, f.hash)));
}

/** Whether this player trusted room `code`'s own file `hash`, for this session or to keep. */
export function trusted(code: string, hash: string): boolean {
	return answered.includes(ownKey(code, hash));
}

/** Whether this phone may load the pack room `code` offers: on the Workshop, or trusted. */
export function mayLoad(code: string, art: RoomArt | undefined): art is RoomArt {
	return art !== undefined && (!art.own || trusted(code, art.hash));
}

/**
 * Add for this Session: nothing is kept, and the items aren't asked about again. Own files
 * are trusted for the session, so the room's pack may load (`mayLoad`).
 */
export function addForSession(
	code: string,
	needs: readonly RoomNeed[],
	own: readonly OwnFile[] = []
): void {
	answer(code, needs, own);
}
