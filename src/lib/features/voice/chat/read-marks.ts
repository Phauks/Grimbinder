/**
 * When this device last read each chat of a slow game (plan M198), by room: the room keeps such a
 * chat for weeks, so opening the game again must not show all of it as new.
 */
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { MAX_GOING_ROOMS } from '#lib/features/room/recent-rooms.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import type { ReadMarks } from './conversations.ts';

const KEY = 'grim-games:chat-read:v1';

interface Kept {
	code: string;
	read: ReadMarks;
}

function parseKept(raw: unknown): Kept[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item: Partial<Record<keyof Kept, unknown>> | null) => {
		const code = typeof item?.code === 'string' ? normaliseRoomCode(item.code) : null;
		if (!code || typeof item?.read !== 'object' || !item.read) return [];
		const read = Object.entries(item.read).filter(([, at]) => typeof at === 'number');
		return [{ code, read: Object.fromEntries(read) as ReadMarks }];
	});
}

export const readMarks = (code: string): ReadMarks =>
	readParsed(KEY, parseKept).find((kept) => kept.code === code)?.read ?? {};

/** The room last read in first, as many as the slow games this device remembers. */
export function keepReadMarks(code: string, read: ReadMarks): void {
	const others = readParsed(KEY, parseKept).filter((kept) => kept.code !== code);
	writeStored(KEY, [{ code, read }, ...others].slice(0, MAX_GOING_ROOMS));
}
