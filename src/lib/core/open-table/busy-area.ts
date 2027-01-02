/**
 * Where a large table opens: makers of Tabletop Simulator tables keep spare pieces far out, and
 * with all of it in view nobody could make out the game in the middle.
 */
import { TABLE_SIZE, type ShownPiece, type Size } from './pieces.ts';

/** Part of a table, by its middle. */
export interface Area extends Size {
	x: number;
	y: number;
}

/** A table up to this big opens with all of it in view. */
const IN_VIEW: Readonly<Size> = { width: 800, height: 500 };
/** The share of the pieces, at each end, that may lie past the edge of the area. */
const PAST = 0.1;
/** Room round the pieces' middles, in the table's units. */
const ROUND = 30;

/** The part most of its pieces lie on, or all of a table that isn't large. */
export function busyArea(
	pieces: Iterable<Pick<ShownPiece, 'x' | 'y'>>,
	{ width, height }: Size
): Area {
	const whole = { x: width / 2, y: height / 2, width, height };
	const all = [...pieces];
	if ((width <= IN_VIEW.width && height <= IN_VIEW.height) || !all.length) return whole;
	const span = (places: number[], least: number, most: number) => {
		const sorted = places.toSorted((a, b) => a - b);
		const past = Math.floor(sorted.length * PAST);
		const [low, high] = [sorted[past], sorted[sorted.length - 1 - past]];
		return {
			middle: (low + high) / 2,
			size: Math.min(Math.max(high - low + 2 * ROUND, least), most)
		};
	};
	const across = span(
		all.map(({ x }) => x),
		TABLE_SIZE.width,
		width
	);
	const down = span(
		all.map(({ y }) => y),
		TABLE_SIZE.height,
		height
	);
	return { x: across.middle, y: down.middle, width: across.size, height: down.size };
}
