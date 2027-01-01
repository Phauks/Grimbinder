/**
 * Tabletop Simulator's dice, counters and clocks as ours (core/open-table/live-parts.ts). A die
 * there has no number of its own: each side is a way it can lie, its rotation value
 * (https://api.tabletopsimulator.com/object/#getrotationvalues), and the side that is up is the
 * one nearest to how it lies now.
 */
import {
	counted,
	MAX_CLOCK_SECONDS,
	type Die,
	type DieSides,
	type LiveParts,
	type TableClock
} from '../open-table/live-parts.ts';
import { MAX_WORDS, type PieceFace } from '../open-table/pieces.ts';
import { placeIn, type Place } from './lying.ts';
import { isObject, objects, pictureLink, text, type Json } from './save-json.ts';

/** One way a thing can lie, and what it then is. */
export interface Side {
	value: string | number;
	turned: Place;
}

/**
 * Each side's turn about x and z, in the order of its numbers, as the dice of real tables have
 * them; y only turns it on the table.
 */
const LYING: Record<DieSides, readonly (readonly [number, number])[]> = {
	2: [
		[0, 0],
		[180, 0]
	],
	4: [
		[18, -120],
		[-90, 0],
		[18, 0],
		[18, 120]
	],
	6: [
		[-90, 0],
		[0, 0],
		[0, -90],
		[0, 90],
		[0, 180],
		[90, 0]
	],
	8: [
		[-33, 90],
		[-33, 180],
		[33, 180],
		[33, 90],
		[33, -90],
		[33, 0],
		[-33, 0],
		[-33, -90]
	],
	10: [
		[-38, 234],
		[38, -233],
		[-38, 20],
		[38, -17],
		[-38, 90],
		[38, -161],
		[-38, 307],
		[38, -304],
		[-38, 163],
		[38, -90]
	],
	12: [
		[27, 72],
		[27, 144],
		[27, -72],
		[-27, 180],
		[90, 0],
		[27, -144],
		[-27, 36],
		[-90, 0],
		[27, 0],
		[-27, 108],
		[-27, -36],
		[-27, -108]
	],
	20: [
		[-11, 17],
		[52, -17],
		[-11, 90],
		[-11, 162],
		[-11, 234],
		[-11, 306],
		[52, 55],
		[52, 198],
		[52, 127],
		[52, -90],
		[-52, 90],
		[-52, -52],
		[-52, 18],
		[-52, 233],
		[11, -234],
		[11, 54],
		[11, -17],
		[11, -90],
		[-52, -198],
		[11, -162]
	]
};
/** The one with round corners was modelled another way up. */
const ROUNDED: (typeof LYING)[6] = [
	[0, 0],
	[90, 0],
	[0, 90],
	[0, -90],
	[-90, 0],
	[0, 180]
];
const COIN = ['Heads', 'Tails'];

const standard = (sides: DieSides, lying = LYING[sides]): Side[] =>
	lying.map(([x, z], i) => ({
		value: sides === 2 ? COIN[i] : i + 1,
		turned: { x, y: 0, z }
	}));

/** Which of its own directions points up when it lies like this. */
function upOf({ x, z }: Pick<Place, 'x' | 'z'>): readonly number[] {
	const [a, b] = [(x * Math.PI) / 180, (z * Math.PI) / 180];
	return [Math.sin(b) * Math.cos(a), Math.cos(b) * Math.cos(a), -Math.sin(a)];
}

/** The side that is up when it lies like this, by its place among them. */
export function sideUp(sides: readonly Side[], turned: Pick<Place, 'x' | 'z'>): number {
	const up = upOf(turned);
	const near = sides.map((side) =>
		upOf(side.turned).reduce((sum, part, i) => sum + part * up[i], 0)
	);
	return near.indexOf(Math.max(...near));
}

/** Numbers are often written as words in the file, and are numbers to a script all the same. */
export const readValue = (value: unknown): string | number => {
	const words = typeof value === 'number' ? value : String(value ?? '');
	return typeof words === 'string' && /^-?\d{1,9}$/.test(words) ? Number(words) : words;
};

/** The sides its file or a script gave it. */
export const ownSides = (save: Json): Side[] =>
	objects(save.RotationValues).map(({ Value, Rotation }) => {
		const { x, y, z } = isObject(Rotation) ? Rotation : {};
		return { value: readValue(Value), turned: placeIn({ X: x, Y: y, Z: z }, '', 0) };
	});

/** What a model its maker brought is used as: 2 is a die and 3 a coin. */
function modelKind(save: Json): number | undefined {
	const model = [save.CustomMesh, save.CustomAssetbundle].find(isObject);
	return typeof model?.TypeIndex === 'number' ? model.TypeIndex : undefined;
}

/** `CustomDice.Type`, in its order. */
const CUSTOM: readonly DieSides[] = [4, 6, 8, 10, 12, 20];
const isSides = (count: number): count is DieSides => count in LYING;

/** How many sides a die has; none for anything else. */
function sidesOf(save: Json): DieSides | undefined {
	const name = String(save.Name ?? '');
	const named = Number(/^Die_(\d+)/.exec(name)?.[1]);
	if (isSides(named)) return named;
	if (name === 'Die_Piecepack') return 6;
	if (name === 'Quarter') return 2;
	if (name === 'Custom_Dice') {
		const image = isObject(save.CustomImage) ? save.CustomImage : {};
		const dice = isObject(image.CustomDice) ? image.CustomDice : {};
		return CUSTOM[Number(dice.Type ?? 1)] ?? 6;
	}
	const kind = modelKind(save);
	if (kind !== 2 && kind !== 3) return undefined;
	const own = ownSides(save).length;
	return isSides(own) ? own : kind === 3 ? 2 : 6;
}

/** Every side of a die, its own or those such a die has; none for what isn't one. */
export function diceSides(save: Json): Side[] | undefined {
	const sides = sidesOf(save);
	if (!sides) return undefined;
	const own = ownSides(save);
	if (own.length === sides) return own;
	return standard(sides, save.Name === 'Die_6_Rounded' ? ROUNDED : undefined);
}

/**
 * Where each number of a custom six-sided die is on its picture, three squares by three with the
 * top row empty: 2, 4 and 5 over 1, 3 and 6. The others' pictures are no grid, so those dice show
 * what each side is called.
 */
const SQUARES = [6, 3, 7, 4, 5, 8];
/** The 1 and the 6 are upside down on it, so that they fold onto the die the right way up. */
const OVER = [6, 8];

/** What a side is called, when that isn't its number; `#` at the start hides it there. */
function sideFace({ value }: Side, at: number): PieceFace {
	const words = text(value).replace(/\s+/g, ' ').slice(0, MAX_WORDS).trim();
	return !words || words.startsWith('#') || words === String(at + 1) ? {} : { words };
}

export function dieOf(save: Json, turned: Pick<Place, 'x' | 'z'>): Die | undefined {
	const all = diceSides(save);
	if (!all) return undefined;
	const sides = all.length as DieSides;
	const image = isObject(save.CustomImage) ? save.CustomImage : {};
	const file = save.Name === 'Custom_Dice' && sides === 6 ? pictureLink(image.ImageURL) : undefined;
	const six = standard(6);
	const pictureOf = ({ turned }: Side) => {
		const at = SQUARES[sideUp(six, turned)];
		const over = OVER.includes(at) ? { over: true as const } : {};
		return file ? { picture: { file, square: { columns: 3, rows: 3, at }, ...over } } : {};
	};
	const faces = all.map((side, at): PieceFace => ({ ...sideFace(side, at), ...pictureOf(side) }));
	const plain = faces.every((face) => !Object.keys(face).length);
	return { sides, up: sideUp(all, turned), ...(plain ? {} : { faces }) };
}

const number = (value: unknown): number =>
	typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** Its clock, which waits for someone to start it: 1 counts down, 2 is a stopwatch. */
function clockOf(save: Json): TableClock {
	const clock = isObject(save.Clock) ? save.Clock : {};
	const mode = clock.ClockState ?? clock.Mode;
	const passed = Math.min(Math.max(Math.round(number(clock.SecondsPassed)), 0), MAX_CLOCK_SECONDS);
	if (mode === 1) return { mode: 'down', durationMs: passed * 1000, elapsedMs: 0 };
	if (mode === 2) return { mode: 'up', durationMs: 0, elapsedMs: passed * 1000 };
	return { mode: 'time', durationMs: 0, elapsedMs: 0 };
}

export type LiveShape = 'die' | 'counter' | 'clock';

/** The die, counter or clock this is, and what it reads; none for any other object. */
export function liveOf(
	save: Json,
	turned: Pick<Place, 'x' | 'z'>
): (LiveParts & { shape: LiveShape }) | undefined {
	if (save.Name === 'Counter') {
		const { value } = isObject(save.Counter) ? save.Counter : {};
		return { shape: 'counter', counter: counted(number(value)) };
	}
	if (save.Name === 'Digital_Clock') return { shape: 'clock', clock: clockOf(save) };
	const die = dieOf(save, turned);
	return die && { shape: 'die', die };
}
