/**
 * Where people sit at the open table: each place is by the side of the table its player's pieces
 * are on, so the app knows whose board is whose (areas.ts). The room keeps who sits where, so
 * every device agrees. A table opened from a file has the places its maker gave it.
 */
import { onTable, type Size } from './pieces.ts';

export interface Point {
	x: number;
	y: number;
}

export interface TablePlace extends Point {
	/** The member who sits there. */
	who?: string;
}

/** The places round a table, in the order people are given them. */
export interface Seating {
	/** What they sit round, which isn't always the middle of the table. */
	middle: Point;
	places: readonly TablePlace[];
}

/** More than any table has room for. */
const MAX_PLACES = 20;

const isPoint = (raw: unknown): raw is Point =>
	typeof raw === 'object' &&
	raw !== null &&
	[(raw as Point).x, (raw as Point).y].every((value) => Number.isFinite(value));

/** The seating in this JSON, with nobody in it yet; none when it isn't one. */
export function readSeating(raw: unknown, size: Size): Seating | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { middle, places } = raw as Record<string, unknown>;
	if (!isPoint(middle) || !Array.isArray(places)) return undefined;
	const points = places.slice(0, MAX_PLACES).filter(isPoint);
	if (!points.length) return undefined;
	return {
		middle: onTable(middle.x, middle.y, size),
		places: points.map(({ x, y }) => onTable(x, y, size))
	};
}

export const placeOf = (seating: Seating | undefined, member: string): number =>
	seating?.places.findIndex(({ who }) => who === member) ?? -1;

/**
 * The seating once this member is at the table: in the first free place, or in that of someone who
 * has gone when there is none. None when nothing changes, as they have a place or there is none.
 */
export function seated(
	seating: Seating | undefined,
	member: string,
	present: (member: string) => boolean
): Seating | undefined {
	if (!seating || placeOf(seating, member) >= 0) return undefined;
	const free = seating.places.findIndex(({ who }) => who === undefined);
	const at = free >= 0 ? free : seating.places.findIndex(({ who }) => !present(who!));
	return at < 0 ? undefined : withPlace(seating, at, { ...seating.places[at], who: member });
}

const withPlace = (seating: Seating, at: number, place: TablePlace): Seating => ({
	...seating,
	places: seating.places.map((old, i) => (i === at ? place : old))
});
