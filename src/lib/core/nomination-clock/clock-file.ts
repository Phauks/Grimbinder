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
 *       "ticks": true, "rim": "bulbs" }
 *
 * Beyond its face and hand (Trevor, 2026-12-22: "Even more han that"; he picked "Both, A first",
 * A being every part of the clock) it may also hold, each on its own:
 *
 *       "behind": "data:image/webp;…",                    drawn round the clock, under the seats
 *       "enough": { "face": "data:…", "numbers": "#fff4e8" },   the face once there are enough votes
 *       "plate": { "picture": "data:…", "base": 30, "tip": 30, "text": "#eef2ff" },
 *       "marks": { "raised": "data:…", "counted": "…", "nominator": "…", "nominated": "…" },
 *       "sounds": { "vote": "data:audio/mpeg;…", "enough": "…" }
 *
 * Or it is a scene instead of a clock (his "B", the second half): a picture for each stage of the
 * vote in place of its face, hand and colours, such as scales that tip. It takes only marks and
 * sounds besides, and a stage left out shows the one before it:
 *
 *       "scene": { "none": "data:…", "third": "…", "twoThirds": "…", "enough": "…" }
 *
 * The hand points right. Between its first `base` and last `tip` pixels it stretches to reach
 * each seat, so its ends keep their shape. A part added to the format later is optional, and a
 * build that doesn't know it leaves it out.
 */
import { dataPictureSize, isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { isRecording } from '#lib/core/sound/sound-pack.ts';

export const CLOCK_KIND = 'nomination-clock';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const CLOCK_FORMAT = 1;
/** The largest clock file, in characters of JSON: every phone in the room loads it once. */
export const MAX_CLOCK_CHARS = 1_800_000;
/** The longest one sound may be, in characters: about fifteen seconds of MP3 at 128 kbps. */
export const MAX_CLOCK_SOUND_CHARS = 320_000;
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

/**
 * How a player's mark round the edge is drawn (Trevor, 2026-12-27: "Allow both as options from the
 * workshop"): a bulb that lights, or a segment of a ring. A line when left out.
 */
export const CLOCK_RIMS = ['bulbs', 'segments'] as const;
export type ClockRim = (typeof CLOCK_RIMS)[number];

/** The pictures a clock may put on the seats in place of the app's own marks. */
export const CLOCK_MARKS = ['raised', 'counted', 'nominator', 'nominated'] as const;
export type ClockMark = (typeof CLOCK_MARKS)[number];
/** What a clock may play: as the count reaches a raised hand, and once there are enough. */
export const CLOCK_SOUNDS = ['vote', 'enough'] as const;
export type ClockSound = (typeof CLOCK_SOUNDS)[number];

/** How far a vote has come, from none to enough, each with its picture in a scene. */
export const SCENE_STAGES = ['none', 'third', 'twoThirds', 'enough'] as const;
export type SceneStage = (typeof SCENE_STAGES)[number];
/** The stages every scene has a picture for. */
export const SCENE_NEEDS = ['none', 'enough'] as const satisfies readonly SceneStage[];
export type ClockScene = Record<(typeof SCENE_NEEDS)[number], string> &
	Partial<Record<SceneStage, string>>;

/** A picture whose middle stretches. */
export interface StretchedPicture {
	picture: string;
	/** Pixels at its start and at its end that never stretch. */
	base: number;
	tip: number;
}

export interface ClockHandPicture extends StretchedPicture {
	width: number;
}

/** Behind the nominated player's name; `text` is the name's colour. */
export interface ClockPlate extends StretchedPicture {
	text: string;
}

/** The parts a clock may leave to the app. */
export interface ClockExtras {
	behind?: string;
	enough?: { face: string; numbers: string };
	plate?: ClockPlate;
	marks?: Partial<Record<ClockMark, string>>;
	sounds?: Partial<Record<ClockSound, string>>;
}

export interface ClockFile extends ClockExtras {
	kind: typeof CLOCK_KIND;
	format: typeof CLOCK_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	/** A clock has its face, hand and colours; a scene has none of them. */
	face?: string;
	hand?: ClockHandPicture;
	colors?: Record<ClockColor, string>;
	scene?: ClockScene;
	/** The hand snaps from seat to seat; it glides when left out. */
	ticks?: true;
	rim?: ClockRim;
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
	| 'bad-plate'
	| 'bad-color'
	| 'bad-sound';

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

const isColor = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

/** A picture and its ends; undefined when they leave nothing between them to stretch. */
function readStretched(raw: Record<string, unknown>): StretchedPicture | undefined {
	const { picture, base, tip } = raw;
	if (!isPicture(picture) || !whole(base) || !whole(tip)) return undefined;
	return base + tip < dataPictureSize(picture)!.width ? { picture, base, tip } : undefined;
}

function readHand(raw: unknown): ClockHandPicture | ClockProblem {
	if (!isObject(raw) || !isPicture(raw.picture)) return 'bad-picture';
	const stretched = readStretched(raw);
	const { width } = raw;
	if (!stretched || typeof width !== 'number') return 'bad-hand';
	if (!(width >= HAND_WIDTH.min && width <= HAND_WIDTH.max)) return 'bad-hand';
	return { ...stretched, width };
}

/** Stops reading a file at its first fault. */
class Fault extends Error {
	readonly problem: ClockProblem;
	readonly where: string;
	constructor(problem: ClockProblem, where: string) {
		super(problem);
		this.problem = problem;
		this.where = where;
	}
}

/** The ones of `names` that `raw` holds, each checked; undefined when it holds none. */
function readSome<K extends string>(
	raw: unknown,
	names: readonly K[],
	fits: (value: unknown) => boolean,
	fault: (name: K) => Fault
): Partial<Record<K, string>> | undefined {
	if (!isObject(raw)) return undefined;
	const held: Partial<Record<K, string>> = {};
	for (const name of names) {
		if (raw[name] === undefined) continue;
		if (!fits(raw[name])) throw fault(name);
		held[name] = raw[name] as string;
	}
	return Object.keys(held).length ? held : undefined;
}

/** Whether a recording is one a clock may hold. */
export const isClockSound = (value: unknown): value is string =>
	isRecording(value) && value.length <= MAX_CLOCK_SOUND_CHARS;

function readExtras(raw: Record<string, unknown>): ClockExtras {
	const extras: ClockExtras = {};
	// A scene has none of a clock's own parts.
	const { behind, enough, plate } = raw.scene === undefined ? raw : {};
	if (behind !== undefined) {
		if (!isPicture(behind)) throw new Fault('bad-picture', 'behind');
		extras.behind = behind;
	}
	if (enough !== undefined) {
		if (!isObject(enough) || !isPicture(enough.face)) throw new Fault('bad-picture', 'enough.face');
		if (!isColor(enough.numbers)) throw new Fault('bad-color', 'enough.numbers');
		extras.enough = { face: enough.face, numbers: enough.numbers.toLowerCase() };
	}
	if (plate !== undefined) {
		if (!isObject(plate) || !isPicture(plate.picture)) throw new Fault('bad-picture', 'plate');
		const stretched = readStretched(plate);
		if (!stretched) throw new Fault('bad-plate', 'plate');
		if (!isColor(plate.text)) throw new Fault('bad-color', 'plate.text');
		extras.plate = { ...stretched, text: plate.text.toLowerCase() };
	}
	const marks = readSome(
		raw.marks,
		CLOCK_MARKS,
		isPicture,
		(name) => new Fault('bad-picture', `marks.${name}`)
	);
	if (marks) extras.marks = marks;
	const sounds = readSome(
		raw.sounds,
		CLOCK_SOUNDS,
		isClockSound,
		(name) => new Fault('bad-sound', `sounds.${name}`)
	);
	if (sounds) extras.sounds = sounds;
	return extras;
}

function readScene(raw: unknown): ClockScene {
	const scene = readSome(
		raw,
		SCENE_STAGES,
		isPicture,
		(stage) => new Fault('bad-picture', `scene.${stage}`)
	);
	for (const stage of SCENE_NEEDS)
		if (!scene?.[stage]) throw new Fault('bad-picture', `scene.${stage}`);
	return scene as ClockScene;
}

/** What a clock is drawn from: its face, hand and colours, or the pictures of its scene. */
function readDrawn(
	raw: Record<string, unknown>
): Pick<ClockFile, 'face' | 'hand' | 'colors' | 'scene' | 'ticks' | 'rim'> {
	if (raw.scene !== undefined) return { scene: readScene(raw.scene) };
	if (!isPicture(raw.face)) throw new Fault('bad-picture', 'face');
	const hand = readHand(raw.hand);
	if (typeof hand === 'string') throw new Fault(hand, 'hand');
	const given = isObject(raw.colors) ? raw.colors : {};
	const colors = {} as Record<ClockColor, string>;
	for (const color of CLOCK_COLORS) {
		const value = given[color];
		if (!isColor(value)) throw new Fault('bad-color', `colors.${color}`);
		colors[color] = value.toLowerCase();
	}
	// A way of drawing it that this build doesn't know is a line.
	const rim = CLOCK_RIMS.find((known) => known === raw.rim);
	return {
		face: raw.face,
		hand,
		colors,
		...(raw.ticks === true ? { ticks: true as const } : {}),
		...(rim ? { rim } : {})
	};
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
	try {
		return {
			ok: true,
			clock: {
				kind: CLOCK_KIND,
				format: CLOCK_FORMAT,
				id: raw.id,
				name,
				...words,
				...readDrawn(raw),
				...readExtras(raw)
			}
		};
	} catch (error) {
		if (error instanceof Fault) return fail(error.problem, error.where);
		throw error;
	}
}

/** The clock as file text, as Download saves it and a room or the Workshop stores it. */
export const clockText = (clock: ClockFile): string => JSON.stringify(clock);
