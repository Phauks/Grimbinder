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

export function isIn(at: Point, area: HiddenArea): boolean {
	const angle = ((area.angle ?? 0) * Math.PI) / 180;
	const [x, y] = [at.x - area.x, at.y - area.y];
	const across = x * Math.cos(angle) + y * Math.sin(angle);
	const down = y * Math.cos(angle) - x * Math.sin(angle);
	return Math.abs(across) <= area.width / 2 && Math.abs(down) <= area.height / 2;
}

export function seesInto({ seers }: HiddenArea, member: string, seating?: Seating): boolean {
	const named =
		!!seers.people?.includes(member) || !!seers.places?.includes(placeOf(seating, member));
	return named !== !!seers.but;
}

/** The areas this member doesn't see into. */
export const closedTo = ({ hidden = [], seating }: Hiding, member: string): HiddenArea[] =>
	hidden.filter((area) => !seesInto(area, member, seating));

/** Says whether this piece is kept from this member: never one in a hand, which has rules of its own. */
export function keptFrom(hiding: Hiding, member: string): (piece: PlacedPiece) => boolean {
	const closed = closedTo(hiding, member);
	return (piece) => onTheTable(piece) && closed.some((area) => isIn(piece, area));
}

/** Whether a piece is in any hidden area, so the table's log says nothing of it. */
export const inHiding = ({ hidden = [] }: Hiding, piece: PlacedPiece): boolean =>
	onTheTable(piece) && hidden.some((area) => isIn(piece, area));

/** The areas this is in, to tell whether a piece has changed areas. */
export const areasOf = ({ hidden = [] }: Hiding, at: Point): HiddenArea[] =>
	hidden.filter((area) => isIn(at, area));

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
