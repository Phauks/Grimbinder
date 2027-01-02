/**
 * A set of dice someone makes and shares (plan M249; Trevor, 2027-01-01: "Allow users to create
 * dice sets as well"): what its dice are made of, one colour for them all, the colour of their
 * numbers, and pictures in place of the numbers. It belongs to no game: any dice the app draws as
 * solids can be drawn from it. Only data: its pictures are held in the file and shown as pictures.
 *
 *     { "kind": "dice-set", "format": 1, "id": "bone-and-gold", "name": "Bone and gold",
 *       "look": "ivory", "colour": "#efe2c4", "numbers": "#8a6a1c",
 *       "sides": { "6": [null, null, null, null, null, { "picture": "data:image/webp;base64,…" }] } }
 *
 * Without a `colour` each die keeps the one its game gave it, so a red and a blue die stay apart.
 * `sides` holds a list for each kind of die with pictures, by its number of sides, from the 1 up;
 * `null` keeps that side's number. A picture is cut into its side like a number, or is printed over
 * all of it with `"whole": true`. A part added to the format later is optional, and a build that
 * doesn't know it leaves it out.
 */
import { isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { isDiceLook, type DiceLook } from '#lib/core/open-table/dice-looks.ts';
import { DIE_SIDES, type DieSides } from '#lib/core/open-table/live-parts.ts';

export const DICE_SET_KIND = 'dice-set';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const DICE_SET_FORMAT = 1;
/** The largest file, in characters of JSON. */
export const MAX_DICE_SET_CHARS = 900_000;
export const MAX_DICE_SET_NAME = 60;
export const MAX_DICE_SET_AUTHOR = 60;
export const MAX_DICE_SET_ABOUT = 2000;

/** What a side shows in place of its number. */
export interface SidePicture {
	picture: string;
	/** Printed over the whole side, not cut into the middle of it. */
	whole?: true;
}
/** One for each side from the 1 up; `null` keeps its number. */
export type SidePictures = (SidePicture | null)[];
export type DicePictures = Partial<Record<DieSides, SidePictures>>;

/** How a person's dice look, whether or not it is kept as a file. */
export interface DiceDesign {
	look: DiceLook;
	/** Of every die; each keeps its own when left out. */
	colour?: string;
	/** Of the numbers; what suits the die when left out. */
	numbers?: string;
	sides?: DicePictures;
}

export interface DiceSetFile extends DiceDesign {
	kind: typeof DICE_SET_KIND;
	format: typeof DICE_SET_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
}

/** Why a file isn't a set of dice this app can use. */
export type DiceSetProblem =
	| 'not-dice'
	| 'other-format'
	| 'too-large'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'bad-look'
	| 'bad-color'
	| 'bad-sides'
	| 'bad-picture';
export type DiceSetRead =
	{ ok: true; set: DiceSetFile } | { ok: false; problem: DiceSetProblem; where?: string };

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const HEX = /^#[0-9a-f]{6}$/i;

const fail = (problem: DiceSetProblem, where?: string) =>
	({ ok: false, problem, ...(where ? { where } : {}) }) as const;

/** Whether parsed JSON says it is a set of dice (of any format), so Import can route it. */
export const isDiceSetFile = (json: unknown): boolean =>
	isObject(json) && json.kind === DICE_SET_KIND;

export const isDiceColour = (raw: unknown): raw is string =>
	typeof raw === 'string' && HEX.test(raw);

const isSides = (raw: string): boolean => DIE_SIDES.some((sides) => String(sides) === raw);

/** Every side with a picture, checked; `where` is the first that isn't right. */
function readSides(
	raw: unknown
): { ok: true; sides?: DicePictures } | { ok: false; problem: DiceSetProblem; where?: string } {
	if (raw === undefined) return { ok: true };
	if (!isObject(raw)) return fail('bad-sides', 'sides');
	const sides: DicePictures = {};
	for (const [count, list] of Object.entries(raw)) {
		// A die this build doesn't have keeps its numbers.
		if (!isSides(count)) continue;
		const where = `sides.${count}`;
		if (!Array.isArray(list) || list.length !== Number(count)) return fail('bad-sides', where);
		const pictures: SidePictures = [];
		for (const [at, side] of list.entries()) {
			if (side === null) pictures.push(null);
			else if (
				isObject(side) &&
				typeof side.picture === 'string' &&
				isSafeDataPicture(side.picture)
			)
				pictures.push({
					picture: side.picture,
					...(side.whole === true && { whole: true as const })
				});
			else return fail('bad-picture', `${where}[${at}]`);
		}
		if (pictures.some(Boolean)) sides[Number(count) as DieSides] = pictures;
	}
	return { ok: true, ...(Object.keys(sides).length ? { sides } : {}) };
}

/**
 * A set of dice from parsed JSON, cleaned up (anything it doesn't know is left out), or what is
 * wrong with it. `size` is the file's length, if known.
 */
export function readDiceSetFile(raw: unknown, size?: number): DiceSetRead {
	if (!isObject(raw) || raw.kind !== DICE_SET_KIND) return fail('not-dice');
	if (raw.format !== DICE_SET_FORMAT) return fail('other-format');
	if ((size ?? JSON.stringify(raw).length) > MAX_DICE_SET_CHARS) return fail('too-large');
	if (typeof raw.id !== 'string' || !ID.test(raw.id)) return fail('no-id');
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name) return fail('no-name');
	if (name.length > MAX_DICE_SET_NAME) return fail('too-long', 'name');
	const words: Pick<DiceSetFile, 'author' | 'about'> = {};
	for (const [field, max] of [
		['author', MAX_DICE_SET_AUTHOR],
		['about', MAX_DICE_SET_ABOUT]
	] as const) {
		const value = raw[field];
		if (value === undefined) continue;
		if (typeof value !== 'string' || value.trim().length > max) return fail('too-long', field);
		if (value.trim()) words[field] = value.trim();
	}
	if (!isDiceLook(raw.look)) return fail('bad-look', 'look');
	const colours: Pick<DiceDesign, 'colour' | 'numbers'> = {};
	for (const part of ['colour', 'numbers'] as const) {
		const value = raw[part];
		if (value === undefined) continue;
		if (!isDiceColour(value)) return fail('bad-color', part);
		colours[part] = value.toLowerCase();
	}
	const read = readSides(raw.sides);
	if (!read.ok) return read;
	const { look, id } = raw;
	return {
		ok: true,
		set: {
			...({ kind: DICE_SET_KIND, format: DICE_SET_FORMAT, id, name } as const),
			...words,
			look,
			...colours,
			...(read.sides && { sides: read.sides })
		}
	};
}

/** The set as file text, as Download saves it and the Workshop stores it. */
export const diceSetText = (set: DiceSetFile): string => JSON.stringify(set);
