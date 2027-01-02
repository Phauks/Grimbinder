/**
 * Which way things lie on a Tabletop Simulator table, and which side its players look from.
 * A turn is in degrees about three axes: y turns a piece round on the table, and half way round
 * either x or z lays it on its face
 * (https://api.tabletopsimulator.com/object/#getrotation).
 */
import { isObject, objects, type Json } from './save-json.ts';

export interface Place {
	x: number;
	y: number;
	z: number;
}

export interface HandArea {
	color: string;
	at: Place;
	/** Which way its player looks: 0 from the near side, 180 from the far side. */
	turned: number;
	scale: Place;
}

/** Their colours that sit at a table, in the order people are given them. */
export const SEAT_COLORS = [
	...['White', 'Brown', 'Red', 'Orange', 'Yellow'],
	...['Green', 'Teal', 'Blue', 'Purple', 'Pink']
] as const;
/** The first hand of each colour that has one, in that order. */
export const seatsIn = (hands: readonly HandArea[]): HandArea[] =>
	SEAT_COLORS.flatMap((color) => hands.find((hand) => hand.color === color) ?? []);

const number = (value: unknown, otherwise: number): number =>
	typeof value === 'number' && Number.isFinite(value) ? value : otherwise;
export const placeIn = (raw: Json, name: string, otherwise: number): Place => ({
	x: number(raw[`${name}X`], otherwise),
	y: number(raw[`${name}Y`], otherwise),
	z: number(raw[`${name}Z`], otherwise)
});
export const transformOf = (save: Json): Json => (isObject(save.Transform) ? save.Transform : {});
export const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

const over = (degrees: number) => Math.cos((degrees * Math.PI) / 180) < 0;

export const liesDown = ({ x, z }: Pick<Place, 'x' | 'z'>): boolean => over(x) !== over(z);
/** Over about x is over about z and half way round. */
export const headingOf = ({ x, y }: Pick<Place, 'x' | 'y'>): number => wrap(over(x) ? y + 180 : y);

/** The hand an object is; none for anything else. */
const handIn = (save: Json, at: Place, turned: number, scale: Place): HandArea[] =>
	save.Name === 'HandTrigger' ? [{ color: String(save.FogColor), at, turned, scale }] : [];
/** Those an older file lists by themselves. */
const olderHands = ({ Hands }: Json): HandArea[] =>
	(isObject(Hands) ? objects(Hands.HandTransforms) : []).map((hand) => ({
		color: String(hand.Color),
		...areaOf(transformOf(hand))
	}));
const areaOf = (from: Json) => ({
	at: placeIn(from, 'pos', 0),
	turned: number(from.rotY, 0),
	scale: placeIn(from, 'scale', 1)
});
/** Where each colour's hand is, in the file's own order. */
export const handsOf = (json: Json): HandArea[] => [
	...objects(json.ObjectStates).flatMap((save) => {
		const { at, turned, scale } = areaOf(transformOf(save));
		return handIn(save, at, turned, scale);
	}),
	...olderHands(json)
];
/** The same as they lie now: scripts make some, move them and take them away. */
export const handsNow = (
	things: Iterable<{ save: Json; at: Place; turned: Place; scale: Place }>,
	json: Json
): HandArea[] => [
	...[...things].flatMap(({ save, at, turned, scale }) => handIn(save, at, turned.y, scale)),
	...olderHands(json)
];

/**
 * Whether nearly all its players look from the far side. Everyone in a room sees the table one way
 * up, so this one is shown from there. People round a circle are on both sides, a few more on one.
 */
export function seenFromFar(json: Json): boolean {
	const at = (side: 0 | 2) =>
		handsOf(json).filter(
			({ turned, at }) => Math.round(wrap(turned) / 90) % 4 === side && at.z > 0 === (side === 2)
		).length;
	return at(2) > 2 * at(0);
}

/** A piece's quarter turn for a heading of theirs: 180 degrees faces the near side. */
export const quarterOf = (heading: number, far: boolean): number =>
	Math.round(wrap(heading - (far ? 0 : 180)) / 90) % 4;
/** And back: the heading of a quarter turn. */
export const headingFrom = (quarter: number, far: boolean): number =>
	wrap(quarter * 90 + (far ? 0 : 180));
