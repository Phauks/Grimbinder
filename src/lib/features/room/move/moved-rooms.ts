/**
 * The rooms someone went on in from their browser in our app, or the other way round
 * (core/sync/room-move.ts), as this side of the two remembers them.
 */
import { readParsed, readStoredText, writeStored, writeStoredText } from '#lib/ui/stored.ts';
import { randomHex } from '#lib/core/codes/random-hex.ts';

const KEY = 'grim-games:moved-rooms:v1';
const PLACE_KEY = 'grim-games:place:v1';
/** Rooms last a day, and few people are in more than one. */
const MAX_ROOMS = 10;

export interface MovedRoom {
	code: string;
	/** What both sides lock and open the box with when this one asks for the seat back. */
	back: string;
	/** The player's key this side was brought, used in this room in place of its own. */
	key?: string;
}

const isHex = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{32,128}$/.test(value);

function parse(raw: unknown): MovedRoom[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item: Partial<Record<keyof MovedRoom, unknown>> | null) => {
		const { code, back, key } = item ?? {};
		if (typeof code !== 'string' || !isHex(back)) return [];
		return [{ code, back, ...(isHex(key) && { key }) }];
	});
}

const all = () => readParsed(KEY, parse);

export const movedRooms = {
	of: (code: string): MovedRoom | undefined => all().find((room) => room.code === code),
	/** Newest first. A key brought here stays through later moves. */
	keep(room: MovedRoom): void {
		const key = room.key ?? this.of(room.code)?.key;
		const rest = all().filter((other) => other.code !== room.code);
		writeStored(KEY, [{ ...room, ...(key && { key }) }, ...rest].slice(0, MAX_ROOMS));
	},
	forget(code: string): void {
		if (!this.of(code)) return;
		writeStored(
			KEY,
			all().filter((room) => room.code !== code)
		);
	}
};

let kept: string | undefined;
/** Which browser or app this is, for a room to tell someone's two sides apart. Says nothing else. */
export function thisPlace(): string {
	kept ??= readStoredText(PLACE_KEY);
	if (!kept) {
		kept = randomHex(16);
		writeStoredText(PLACE_KEY, kept);
	}
	return kept;
}
