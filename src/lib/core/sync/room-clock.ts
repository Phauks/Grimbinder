/**
 * The nomination clock the Storyteller's board shows (core/nomination-clock/clock-file.ts), for
 * every grim in its room: like the board's background, the table sees the one clock (PublicLook).
 * The Storyteller's device uploads its file, named by the SHA-256 of its text; the room keeps one
 * and deletes it with the room.
 */
import { MAX_CLOCK_CHARS } from '#lib/core/nomination-clock/clock-file.ts';

/** The largest clock a room takes, in bytes: a name in any script beside the pictures. */
export const MAX_ROOM_CLOCK_BYTES = MAX_CLOCK_CHARS + 20_000;

/** Where a room's clock is uploaded and loaded: in the path, never a query string. */
export function roomClockPath(code: string, hash: string): string {
	return `/api/room/${code}/clock/${hash}`;
}

/** The room code and clock a path names, or undefined for any other path. */
export function parseRoomClockPath(pathname: string): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/clock\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}
