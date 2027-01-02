/**
 * Hidden areas of the open table (plan M263): a part of it whose pieces only some of its players
 * see, such as what lies behind a player's screen. Everyone is told where an area is and who sees
 * into it; the room server sends the rest nothing of a piece in there, not even that it is one. A
 * piece is in an area when its middle is, and one in two areas is seen by who sees into both.
 */
import {
	MAX_TABLE_SIZE,
	onTable,
	onTheTable,
	TABLE_SIZE,
	type Piece,
	type PlacedPiece,
	type Size
} from './pieces.ts';
import { isAreaKnown, type AreaKnown } from './known.ts';
import { placeOf, type Point, type Seating } from './places.ts';

/** Who sees into an area: these places at the table, whoever sits there, or these people. */
export interface Seers {
	/** By their number in `Seating.places`. */
	places?: readonly number[];
	/** By member id. */
	people?: readonly string[];
	/** Everyone but them. */
	but?: true;
}

/** `x` and `y` are its middle. With nobody in `seers`, nobody sees into it. */
export interface HiddenArea extends Point, Size {
	id: string;
	/** Degrees clockwise, under 180. */
	angle?: number;
	seers: Seers;
	/** What the others are told of the pieces in it; nothing when it isn't said. */
	known?: AreaKnown;
}

/** What of a table says what is hidden on it. */
export interface Hiding {
	hidden?: readonly HiddenArea[];
	seating?: Seating;
}

export const MAX_HIDDEN_AREAS = 40;
/** The smallest a side of one is. */
export const LEAST_AREA = 4;

/** This way turned clockwise by these degrees. */
function turned({ x, y }: Point, degrees = 0): Point {
	const angle = (degrees * Math.PI) / 180;
	return {
		x: x * Math.cos(angle) - y * Math.sin(angle),
		y: y * Math.cos(angle) + x * Math.sin(angle)
	};
}

export function isIn(at: Point, area: HiddenArea): boolean {
	const { x: across, y: down } = turned({ x: at.x - area.x, y: at.y - area.y }, -(area.angle ?? 0));
	return Math.abs(across) <= area.width / 2 && Math.abs(down) <= area.height / 2;
}

/** Someone who isn't at the table, with no member id, sees into none, even one shown to everyone but a few. */
export function seesInto(
	{ seers }: HiddenArea,
	member: string | undefined,
	seating?: Seating
): boolean {
	if (member === undefined) return false;
	const named =
		!!seers.people?.includes(member) || !!seers.places?.includes(placeOf(seating, member));
	return named !== !!seers.but;
}

/** The areas this member doesn't see into. */
export const closedTo = (
	{ hidden = [], seating }: Hiding,
	member: string | undefined
): HiddenArea[] => hidden.filter((area) => !seesInto(area, member, seating));

/** Says whether this piece is kept from this member: never one in a hand, which has rules of its own. */
export function keptFrom(
	hiding: Hiding,
	member: string | undefined
): (piece: PlacedPiece) => boolean {
	const closed = closedTo(hiding, member);
	return (piece) => onTheTable(piece) && closed.some((area) => isIn(piece, area));
}

/** Whether a piece is in any hidden area, so the table's log says nothing of it. */
export const inHiding = ({ hidden = [] }: Hiding, piece: PlacedPiece): boolean =>
	onTheTable(piece) && hidden.some((area) => isIn(piece, area));

/** The areas this is in, to tell whether a piece has changed areas. */
export const areasOf = ({ hidden = [] }: Hiding, at: Point): HiddenArea[] =>
	hidden.filter((area) => isIn(at, area));

/** How far from an area's edge a new piece is put, so that none of it lies under the cover. */
const CLEAR = 12;
/**
 * The place nearest this one that is clear of these areas, for a piece nobody dragged there: in an
 * area its person doesn't see into, it would be gone as soon as it was added.
 */
export function clearOf(at: Point, areas: readonly HiddenArea[], size: Size): Point {
	const wide = areas.map((area) => ({
		...area,
		width: area.width + 2 * CLEAR,
		height: area.height + 2 * CLEAR
	}));
	for (let far = 0; far <= Math.max(size.width, size.height); far += 4)
		for (let way = 0; way < 360; way += 30) {
			const by = turned({ x: 0, y: far }, way);
			const place = onTable(at.x + by.x, at.y + by.y, size);
			if (!wide.some((area) => isIn(place, area))) return place;
		}
	return at;
}

/**
 * Whether this member may move an area, take it away or change who sees into it, which can show
 * others what is in there: someone who sees into it may, or anyone while nobody here does, so that
 * what someone who left had hidden is never lost to the table.
 */
export const mayChangeArea = (
	area: HiddenArea,
	member: string,
	people: readonly string[],
	seating?: Seating
): boolean =>
	seesInto(area, member, seating) || !people.some((who) => seesInto(area, who, seating));

/** Everyone who sees into it after this person is let in or kept out, whoever is away too. */
export function seersWith(
	area: HiddenArea,
	{ member, sees }: { member: string; sees: boolean },
	people: readonly string[],
	seating?: Seating
): string[] {
	const seated = seating?.places.flatMap(({ who }) => who ?? []) ?? [];
	const known = new Set([...(area.seers.people ?? []), ...seated, ...people]);
	const others = [...known].filter((who) => who !== member && seesInto(area, who, seating));
	return sees ? [...others, member] : others;
}

const sameSize = (
	one: Pick<HiddenArea, 'width' | 'height' | 'angle'>,
	other: Pick<HiddenArea, 'width' | 'height' | 'angle'>
) => one.width === other.width && one.height === other.height && one.angle === other.angle;

/**
 * Says how far this piece goes along as an area becomes `to`: moved as it is, an area takes what is
 * in it with it, so that shows nobody what it hides. Made another size, it leaves all where it is.
 */
export function carriedBy(
	area: HiddenArea,
	to: Omit<HiddenArea, 'seers' | 'known'>
): (piece: PlacedPiece) => Point | undefined {
	const by = { x: to.x - area.x, y: to.y - area.y };
	const goes = sameSize(area, to);
	return (piece) => (goes && onTheTable(piece) && isIn(piece, area) ? by : undefined);
}

/** A corner of an area as it lies unturned: left or right, and top or bottom. */
export type AreaCorner = readonly [across: -1 | 1, down: -1 | 1];

const fromMiddle = ({ width, height, angle }: HiddenArea, [across, down]: AreaCorner): Point =>
	turned({ x: (across * width) / 2, y: (down * height) / 2 }, angle);

/** Where a corner of an area is on the table. */
export function cornerAt(area: HiddenArea, corner: AreaCorner): Point {
	const way = fromMiddle(area, corner);
	return { x: area.x + way.x, y: area.y + way.y };
}

/** The area made this size from a corner, the one across from it staying where it is. */
export function sized(area: HiddenArea, corner: AreaCorner, size: Size): HiddenArea {
	const width = sideOf(size.width, MAX_TABLE_SIZE.width);
	const height = sideOf(size.height, MAX_TABLE_SIZE.height);
	const before = fromMiddle(area, corner);
	const after = fromMiddle({ ...area, width, height }, corner);
	return {
		...area,
		width,
		height,
		x: area.x - before.x + after.x,
		y: area.y - before.y + after.y
	};
}

/** The area with this corner dragged here. */
export function stretched(area: HiddenArea, corner: AreaCorner, to: Point): HiddenArea {
	const half = fromMiddle(area, corner);
	const across = { x: to.x - area.x + half.x, y: to.y - area.y + half.y };
	const reach = turned(across, -(area.angle ?? 0));
	return sized(area, corner, { width: corner[0] * reach.x, height: corner[1] * reach.y });
}

/** Whether something lies in an area that this member, by their place, sees into. */
export const hidesSomethingFor = (
	{ hidden = [], seating }: Hiding,
	member: string,
	pieces: Iterable<Piece>
): boolean => {
	const own = hidden.filter((area) => !area.seers.but && seesInto(area, member, seating));
	return (
		!!own.length &&
		[...pieces].some((piece) => onTheTable(piece) && own.some((area) => isIn(piece, area)))
	);
};

const isNumber = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);
const round = (value: number) => Math.round(value * 10) / 10;
const sideOf = (value: number, most: number) => round(Math.min(Math.max(value, LEAST_AREA), most));

/** Where an area in this JSON lies, and how big it is; none when it isn't one. */
export function readAreaShape(
	raw: Record<string, unknown>,
	size: Size = TABLE_SIZE
): Omit<HiddenArea, 'id' | 'seers' | 'known'> | undefined {
	const { x, y, width, height, angle = 0 } = raw;
	if (![x, y, width, height, angle].every(isNumber)) return undefined;
	const turned = (((Math.round(angle as number) % 180) + 180) % 180) as number;
	return {
		...onTable(x as number, y as number, size),
		width: sideOf(width as number, MAX_TABLE_SIZE.width),
		height: sideOf(height as number, MAX_TABLE_SIZE.height),
		...(turned ? { angle: turned } : {})
	};
}

/** The areas in a file's JSON, each with an id from `id`: seen from places, as its people aren't here. */
export function readHiddenAreas(
	raw: unknown,
	size: Size,
	places: number,
	id: () => string
): HiddenArea[] {
	if (!Array.isArray(raw)) return [];
	return raw.slice(0, MAX_HIDDEN_AREAS).flatMap((one): HiddenArea[] => {
		if (typeof one !== 'object' || one === null) return [];
		const shape = readAreaShape(one, size);
		if (!shape) return [];
		const { known } = one as Record<string, unknown>;
		const given = ((one as Record<string, unknown>).seers ?? {}) as Record<string, unknown>;
		const seen = (Array.isArray(given.places) ? given.places : []).filter(
			(at): at is number => Number.isInteger(at) && at >= 0 && at < places
		);
		return [
			{
				id: id(),
				...shape,
				seers: {
					...(seen.length ? { places: [...new Set(seen)] } : {}),
					// Of nobody, it would be an area that hides nothing.
					...(given.but === true && seen.length ? { but: true as const } : {})
				},
				...(isAreaKnown(known) ? { known } : {})
			}
		];
	});
}
