/**
 * A nomination clock someone shares in the Workshop (Trevor, 2026-12-22: "Allow workshop item to
 * replace the clock for nominations"; he picked "A", a creator's own pictures, "to start"): the
 * clock's face and its hand as pictures, the colours the app writes on them in, and how the hand
 * moves. The app still draws the count, each player's mark round the edge and the raised hands,
 * so every clock reads the same. Only data: pictures are held in the file and shown as pictures.
 *
 *     { "kind": "nomination-clock", "format": 1, "id": "full-moon", "name": "Full moon",
 *       "face": "data:image/webp;base64,…",
 *       "hand": { "picture": "data:image/webp;base64,…", "base": 60, "tip": 125, "width": 1.6 },
 *       "colors": { "numbers": "#1b2440", "marks": "#dfe6ff", "counted": "#ffd877" },
 *       "ticks": true }
 *
 * The hand points right. Between its first `base` and last `tip` pixels it stretches to reach
 * each seat, so its ends keep their shape. A part added to the format later is optional, and a
 * build that doesn't know it leaves it out.
 */
import { dataPictureSize, isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import { isObject } from '#lib/core/data/validate.ts';

export const CLOCK_KIND = 'nomination-clock';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const CLOCK_FORMAT = 1;
/** The largest clock file, in characters of JSON: every phone in the room loads it once. */
export const MAX_CLOCK_CHARS = 500_000;
export const MAX_CLOCK_NAME = 60;
export const MAX_CLOCK_AUTHOR = 60;
export const MAX_CLOCK_ABOUT = 2000;
/** How thick the hand is drawn, in the board's own unit (`--u`). */
export const HAND_WIDTH = { min: 0.4, max: 3, step: 0.1, default: 1.6 } as const;

export const CLOCK_COLORS = ['numbers', 'marks', 'counted'] as const;
export type ClockColor = (typeof CLOCK_COLORS)[number];
/** What a clock being made starts with. */
export const DEFAULT_CLOCK_COLORS: Readonly<Record<ClockColor, string>> = {
	numbers: '#f4e9cf',
	marks: '#f4e9cf',
	counted: '#ffd877'
};

export interface ClockHandPicture {
	picture: string;
	/** Pixels at its start and at its end that never stretch. */
	base: number;
	tip: number;
	width: number;
}

export interface ClockFile {
	kind: typeof CLOCK_KIND;
	format: typeof CLOCK_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	face: string;
	hand: ClockHandPicture;
	colors: Record<ClockColor, string>;
	/** The hand snaps from seat to seat; it glides when left out. */
	ticks?: true;
}

/** Why a file isn't a clock this app can use. */
export type ClockProblem =
	| 'not-clock'
	| 'other-format'
	| 'too-large'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'bad-picture'
	| 'bad-hand'
	| 'bad-color';

export type ClockRead =
	{ ok: true; clock: ClockFile } | { ok: false; problem: ClockProblem; where?: string };

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const HEX = /^#[0-9a-f]{6}$/i;

const fail = (problem: ClockProblem, where?: string): ClockRead => ({
	ok: false,
	problem,
	...(where ? { where } : {})
});

/** Whether parsed JSON says it is a nomination clock (of any format), so Import can route it. */
export function isClockFile(json: unknown): boolean {
	return isObject(json) && json.kind === CLOCK_KIND;
}

/** Whether `id` can be a clock's, as a setting names the one in use. */
export const isClockId = (id: unknown): id is string => typeof id === 'string' && ID.test(id);

const isPicture = (value: unknown): value is string =>
	typeof value === 'string' && isSafeDataPicture(value);

const whole = (value: unknown): value is number =>
	Number.isInteger(value) && (value as number) >= 0;

function readHand(raw: unknown): ClockHandPicture | ClockProblem {
	if (!isObject(raw) || !isPicture(raw.picture)) return 'bad-picture';
	const { picture, base, tip, width } = raw;
	if (!whole(base) || !whole(tip) || base + tip >= dataPictureSize(picture)!.width)
		return 'bad-hand';
	if (typeof width !== 'number' || !(width >= HAND_WIDTH.min && width <= HAND_WIDTH.max))
		return 'bad-hand';
	return { picture, base, tip, width };
}

/**
 * A clock from parsed JSON, cleaned up (anything it doesn't know is left out), or what is wrong
 * with it. `size` is the file's length, if known.
 */
export function readClockFile(raw: unknown, size?: number): ClockRead {
	if (!isObject(raw) || raw.kind !== CLOCK_KIND) return fail('not-clock');
	if (raw.format !== CLOCK_FORMAT) return fail('other-format');
	if ((size ?? JSON.stringify(raw).length) > MAX_CLOCK_CHARS) return fail('too-large');
	if (!isClockId(raw.id)) return fail('no-id');
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name) return fail('no-name');
	if (name.length > MAX_CLOCK_NAME) return fail('too-long', 'name');
	const words: Pick<ClockFile, 'author' | 'about'> = {};
	for (const [field, max] of [
		['author', MAX_CLOCK_AUTHOR],
		['about', MAX_CLOCK_ABOUT]
	] as const) {
		const value = raw[field];
		if (value === undefined) continue;
		if (typeof value !== 'string' || value.trim().length > max) return fail('too-long', field);
		if (value.trim()) words[field] = value.trim();
	}
	if (!isPicture(raw.face)) return fail('bad-picture', 'face');
	const hand = readHand(raw.hand);
	if (typeof hand === 'string') return fail(hand, 'hand');
	const given = isObject(raw.colors) ? raw.colors : {};
	const colors = {} as ClockFile['colors'];
	for (const color of CLOCK_COLORS) {
		const value = given[color];
		if (typeof value !== 'string' || !HEX.test(value)) return fail('bad-color', `colors.${color}`);
		colors[color] = value.toLowerCase();
	}
	return {
		ok: true,
		clock: {
			kind: CLOCK_KIND,
			format: CLOCK_FORMAT,
			id: raw.id,
			name,
			...words,
			face: raw.face,
			hand,
			colors,
			...(raw.ticks === true ? { ticks: true as const } : {})
		}
	};
}

/** The clock as file text, as Download saves it and a room or the Workshop stores it. */
export const clockText = (clock: ClockFile): string => JSON.stringify(clock);
