/**
 * The screens a game brings with it (plan M251): the menus and panels of an imported Tabletop
 * Simulator table, as plain data the app draws with its own parts. The scripts that fill them run
 * on the host's device (tabletop-simulator/scripts/screens.ts), the room checks every field and
 * sends each person only what they may see (`screensFor`), and a press goes back to the scripts.
 */
import { keyedChanged, readGone, type KeyedChange } from './keyed-change.ts';
import { readScriptWords } from './script-buttons.ts';

/** A length in a screen's own pixels, or a share of what it is in, such as `50%`. */
export type ScreenLength = number | `${number}%`;
/** Where something is held, each way: 0 is left or top, 50 the middle, 100 right or bottom. */
export type ScreenHold = [x: 0 | 50 | 100, y: 0 | 50 | 100];

export const SCREEN_PARTS = [
	'box',
	'button',
	'toggle',
	'slider',
	'choice',
	'input',
	'bar'
] as const;

export interface ScreenPart {
	/** Its own for as long as the screen is there. */
	id: number;
	/**
	 * `box` is anything with no look of its own: a panel, words, a picture, a row of others. A
	 * `choice` is one of some options, an `input` is written in, and a `bar` is how far something is.
	 */
	kind: (typeof SCREEN_PARTS)[number];
	/** The only members who may see it and what is in it. Never leaves the room. */
	who?: string[];
	/** The corner, side or middle of what it is in that it is held to, and how far from there. */
	hold?: ScreenHold;
	dx?: number;
	dy?: number;
	width?: ScreenLength;
	height?: ScreenLength;
	scale?: number;
	/** Degrees clockwise. */
	turn?: number;
	/** `#rrggbb` or `#rrggbbaa`. */
	ground?: string;
	/** The SHA-256 of its picture in the room; `whole` keeps its shape. */
	picture?: string;
	whole?: true;
	line?: { colour: string; width: number };
	words?: string;
	size?: number;
	ink?: string;
	/** Where its words are, or what is laid out in it. */
	to?: ScreenHold;
	bold?: true;
	italic?: true;
	/** Its words shrink to fit it. */
	fit?: true;
	/** How what is in it is laid out; on top of each other with none. */
	flow?: 'row' | 'column' | 'grid';
	gap?: number;
	/** What is laid out in it is only as wide, or as high, as it needs; it fills the room with none. */
	hugX?: true;
	hugY?: true;
	/** A grid's: how big each place in it is, and how many are in a row; as many as fit with none. */
	cell?: [width: number, height: number];
	columns?: number;
	/** Its share of the room left in its row or column, 1 with none; 0 keeps the size it has. */
	grow?: number;
	/** What is larger than it can be scrolled, this way. */
	scroll?: 'x' | 'y';
	/** Top, right, bottom, left. */
	pad?: [number, number, number, number];
	/** Pressing it tells the scripts. */
	press?: true;
	/** Shown, but can't be pressed now. */
	off?: true;
	/** A toggle, or a button that stays down, that is on; and how big a toggle's box is. */
	on?: true;
	tick?: number;
	/** A slider's or a bar's; a choice's is which of its options it is at. */
	value?: number;
	least?: number;
	most?: number;
	/** It stops at whole numbers only. */
	steps?: true;
	/** The part of a bar that is full. */
	fill?: string;
	options?: string[];
	/** What an input says while it is empty, the most letters in it, and what it takes. */
	hint?: string;
	longest?: number;
	lines?: true;
	only?: 'whole' | 'number';
	tip?: string;
	parts?: ScreenPart[];
}

export interface TableScreen {
	id: string;
	/** On the table, where; none for one over the whole view. */
	at?: {
		/** The piece it lies on, and its middle from there; on the table by itself with none. */
		on?: string;
		x: number;
		y: number;
		turn: number;
		/** How many of the table's units one of its pixels is. */
		unit: number;
	};
	/** In its own pixels. */
	width: number;
	height: number;
	parts: ScreenPart[];
}

export type ScreenChange = KeyedChange<TableScreen>;

export const MAX_SCREENS = 200;
/** Of one screen, with everything in it; the largest of 111 mods looked at has about 400. */
const MAX_PARTS = 2000;
const MAX_DEPTH = 20;
export const MAX_SCREEN_WORDS = 600;
/** Of one screen as JSON: each is stored, and sent, whole. */
export const MAX_SCREEN_LENGTH = 300_000;
/** The furthest or largest anything on one is, in its own pixels. */
const FAR = 10_000;
const MAX_OPTIONS = 200;

export const changedScreens = (was: readonly TableScreen[], change: ScreenChange): TableScreen[] =>
	keyedChanged(was, change, MAX_SCREENS);

/* Who sees it. */

function partsFor(parts: readonly ScreenPart[], member: string): ScreenPart[] {
	return parts.flatMap(({ who, parts: inside, ...part }) => {
		if (who && !who.includes(member)) return [];
		return [{ ...part, ...(inside ? { parts: partsFor(inside, member) } : {}) }];
	});
}

/** The screens as this member may see them, without a word of who else sees what. */
export const screensFor = (screens: readonly TableScreen[], member: string): TableScreen[] =>
	screens.flatMap((screen) => {
		const parts = partsFor(screen.parts, member);
		return parts.length ? [{ ...screen, parts }] : [];
	});

/** What to call a screen: the largest words on it that aren't a control's. */
export function screenTitle({ parts }: Pick<TableScreen, 'parts'>): string | undefined {
	const titles = (some: readonly ScreenPart[]): ScreenPart[] =>
		some.flatMap((part) => (part.press ? [] : [part, ...titles(part.parts ?? [])]));
	return titles(parts)
		.filter(({ words = '' }) => words && words.length <= 40)
		.reduce<ScreenPart | undefined>(
			(most, part) => (most && most.size! >= (part.size ?? 0) ? most : part),
			undefined
		)?.words;
}

/* A press. */

/** What the scripts are told was pressed: the screen and the part, which the room looks up. */
export const pressId = (screen: string, part: number): string => `${screen}:screen:${part}`;

function findPart(parts: readonly ScreenPart[], id: number): ScreenPart | undefined {
	for (const part of parts) {
		const found = part.id === id ? part : findPart(part.parts ?? [], id);
		if (found) return found;
	}
	return undefined;
}

/** The part this names, on the screens as the person who pressed it sees them. */
export function pressedPart(
	screens: readonly TableScreen[],
	pressed: unknown
): ScreenPart | undefined {
	const [, id, part] = /^([\w-]{1,40}):screen:(\d{1,7})$/.exec(String(pressed)) ?? [];
	const screen = screens.find((one) => one.id === id);
	return screen && findPart(screen.parts, Number(part));
}

/** What is written in an input, or none when it takes only a number and this isn't one. */
function writtenIn({ only, longest }: Partial<ScreenPart>, raw: unknown): string | undefined {
	if (typeof raw !== 'string') return undefined;
	const words = readScriptWords(raw, longest ?? MAX_SCREEN_WORDS);
	const number = only === 'whole' ? /^-?\d+$/ : /^-?(?:\d+\.?\d*|\.\d+)$/;
	return words && only && !number.test(words) ? undefined : words;
}

/** What the scripts are told of a press with this value, or none when it can't be done. */
export function pressValue({ kind, press, off, ...part }: ScreenPart, raw: unknown) {
	if (!press || off) return undefined;
	if (kind === 'input') return writtenIn(part, raw);
	if (kind === 'choice') {
		const at = typeof raw === 'string' && /^\d{1,3}$/.test(raw) ? Number(raw) : -1;
		return part.options?.[at] === undefined ? undefined : String(at);
	}
	if (kind === 'toggle') return raw === 'True' || raw === 'False' ? raw : undefined;
	if (kind !== 'slider') return '-1';
	const value = typeof raw === 'string' && raw ? Number(raw) : NaN;
	const { least = 0, most = 1, steps } = part;
	if (!(value >= least && value <= most)) return undefined;
	return String(steps ? Math.round(value) : value);
}

/** Every part of a screen that can be pressed, moved or switched now. */
export const controlsOf = (parts: readonly ScreenPart[]): ScreenPart[] =>
	parts.flatMap((part) => [
		...(part.press && !part.off ? [part] : []),
		...controlsOf(part.parts ?? [])
	]);

/** The one button or toggle a screen has, which is pressed where it is; none when it has more. */
export function loneControl({ parts }: Pick<TableScreen, 'parts'>): ScreenPart | undefined {
	const controls = controlsOf(parts);
	const [only] = controls;
	return controls.length === 1 && /^(?:button|toggle)$/.test(only.kind) ? only : undefined;
}

/** What pressing it sends: a toggle is told what it is to be, and an input is written in first. */
export function valueOfPress({ kind, on }: ScreenPart): string | undefined {
	if (kind === 'input') return undefined;
	return kind === 'toggle' ? (on ? 'False' : 'True') : '-1';
}

/* Reading them: every field is unchecked. */

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const between = (value: unknown, low: number, high: number): number | undefined =>
	typeof value === 'number' && value >= low && value <= high ? value : undefined;
const whole = (value: unknown, low: number, high: number) =>
	Number.isInteger(value) ? between(value, low, high) : undefined;
const far = (value: unknown) => between(value, -FAR, FAR);
const length = (value: unknown): ScreenLength | undefined =>
	typeof value === 'string'
		? /^\d{1,4}(?:\.\d{1,3})?%$/.test(value)
			? (value as ScreenLength)
			: undefined
		: between(value, 0, FAR);
const colour = (value: unknown) =>
	typeof value === 'string' && /^#(?:[0-9a-f]{2}){3,4}$/.test(value) ? value : undefined;
const held = (value: unknown): ScreenHold | undefined =>
	Array.isArray(value) && value.length === 2 && value.every((at) => [0, 50, 100].includes(at))
		? (value as ScreenHold)
		: undefined;
const name = (value: unknown) =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value) ? value : undefined;
/** Only the fields that are there. */
function only<T extends object>(fields: T): Partial<T> {
	for (const key of Object.keys(fields) as (keyof T)[])
		if (fields[key] === undefined || fields[key] === '') delete fields[key];
	return fields;
}
const yes = (value: unknown) => (value === true ? (true as const) : undefined);

function readPart(raw: unknown, left: { parts: number }, depth: number): ScreenPart | undefined {
	if (!isObject(raw) || depth > MAX_DEPTH || left.parts <= 0) return undefined;
	const id = whole(raw.id, 0, 9_999_999);
	const kind = SCREEN_PARTS.find((one) => one === raw.kind);
	if (id === undefined || !kind) return undefined;
	left.parts--;
	const line = isObject(raw.line) ? raw.line : {};
	const [edge, width] = [colour(line.colour), between(line.width, 0, 200)];
	const pad = Array.isArray(raw.pad) ? raw.pad.map((one) => between(one, 0, FAR)) : [];
	const cell = Array.isArray(raw.cell) ? raw.cell.map((one) => between(one, 1, FAR)) : [];
	const who = Array.isArray(raw.who) ? raw.who.filter((one) => name(one)).slice(0, 100) : undefined;
	const parts = Array.isArray(raw.parts) ? readParts(raw.parts, left, depth + 1) : undefined;
	return {
		id,
		kind,
		// Anything there but a list shuts everyone out, rather than letting everyone in.
		...(raw.who === undefined ? {} : { who: who ?? [] }),
		...only({
			hold: held(raw.hold),
			dx: far(raw.dx),
			dy: far(raw.dy),
			width: length(raw.width),
			height: length(raw.height),
			scale: between(raw.scale, 0.01, 100),
			turn: between(raw.turn, -360, 360),
			ground: colour(raw.ground),
			picture:
				typeof raw.picture === 'string' && /^[0-9a-f]{64}$/.test(raw.picture)
					? raw.picture
					: undefined,
			whole: yes(raw.whole),
			line: edge && width ? { colour: edge, width } : undefined,
			words: readScriptWords(raw.words, MAX_SCREEN_WORDS),
			size: between(raw.size, 1, 1000),
			ink: colour(raw.ink),
			to: held(raw.to),
			bold: yes(raw.bold),
			italic: yes(raw.italic),
			fit: yes(raw.fit),
			flow: (['row', 'column', 'grid'] as const).find((one) => one === raw.flow),
			gap: between(raw.gap, 0, FAR),
			hugX: yes(raw.hugX),
			hugY: yes(raw.hugY),
			cell:
				cell.length === 2 && !cell.includes(undefined) ? (cell as ScreenPart['cell']) : undefined,
			columns: whole(raw.columns, 1, 100),
			grow: between(raw.grow, 0, 100),
			scroll: (['x', 'y'] as const).find((one) => one === raw.scroll),
			pad: pad.length === 4 && !pad.includes(undefined) ? (pad as ScreenPart['pad']) : undefined,
			press: yes(raw.press),
			off: yes(raw.off),
			on: yes(raw.on),
			tick: between(raw.tick, 1, 1000),
			value: between(raw.value, -1e9, 1e9),
			least: between(raw.least, -1e9, 1e9),
			most: between(raw.most, -1e9, 1e9),
			steps: yes(raw.steps),
			fill: colour(raw.fill),
			options: Array.isArray(raw.options)
				? raw.options.slice(0, MAX_OPTIONS).map((one) => readScriptWords(one, MAX_SCREEN_WORDS))
				: undefined,
			hint: readScriptWords(raw.hint, MAX_SCREEN_WORDS),
			longest: whole(raw.longest, 1, MAX_SCREEN_WORDS),
			lines: yes(raw.lines),
			only: (['whole', 'number'] as const).find((one) => one === raw.only),
			tip: readScriptWords(raw.tip, MAX_SCREEN_WORDS),
			parts: parts?.length ? parts : undefined
		})
	};
}
const readParts = (raw: unknown[], left: { parts: number }, depth: number): ScreenPart[] =>
	raw.slice(0, MAX_PARTS).flatMap((one) => readPart(one, left, depth) ?? []);

function readScreen(raw: unknown): TableScreen | undefined {
	if (!isObject(raw) || !Array.isArray(raw.parts)) return undefined;
	const id = name(raw.id);
	const [width, height] = [between(raw.width, 1, FAR), between(raw.height, 1, FAR)];
	if (!id || !width || !height) return undefined;
	const at = isObject(raw.at) ? raw.at : undefined;
	const [x, y, turn] = [far(at?.x), far(at?.y), between(at?.turn, -360, 360)];
	const unit = between(at?.unit, 0.0001, 100);
	if (at && (x === undefined || y === undefined || turn === undefined || !unit)) return undefined;
	const on = name(at?.on);
	const screen: TableScreen = {
		id,
		...(at ? { at: { ...(on ? { on } : {}), x: x!, y: y!, turn: turn!, unit: unit! } } : {}),
		width,
		height,
		parts: readParts(raw.parts, { parts: MAX_PARTS }, 0)
	};
	return JSON.stringify(screen).length > MAX_SCREEN_LENGTH ? undefined : screen;
}

export const readScreenChange = (raw: {
	set: unknown;
	gone: unknown;
	all?: unknown;
}): ScreenChange => ({
	set: (Array.isArray(raw.set) ? raw.set.slice(0, MAX_SCREENS) : []).flatMap(
		(one) => readScreen(one) ?? []
	),
	gone: readGone(raw.gone, MAX_SCREENS),
	...(raw.all === true ? { all: true } : {})
});
