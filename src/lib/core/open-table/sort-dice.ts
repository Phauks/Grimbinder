/** Dice lined up by how many sides they have, then by the number that is up (Trevor, 2027-01-01). */
import type { DieSides } from './live-parts.ts';
import type { ShownPiece } from './pieces.ts';

interface Place {
	x: number;
	y: number;
}

interface Lying extends Place {
	width: number;
}

export interface SortedDie extends Lying {
	id: string;
	sides: DieSides;
	up: number;
}

/** Where they may go: a dice tray's inside, or the whole table. */
export interface SortRoom {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** From the middle of one die to the next, of the widest one's width. */
const APART = 1.3;
/** Rows are no longer than this many dice, so that they can be counted. */
const ROW = 10;
/** How far the rows are moved at a time to find a free spot, and how often. */
const MOVES = Array.from({ length: 25 }, (_, i) => [Math.floor(i / 5) - 2, (i % 5) - 2])
	.flatMap(([x, y]) => [
		[x, y],
		[x * 2.5, y * 2.5]
	])
	.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

const inOrder = (a: Pick<SortedDie, 'id' | 'sides' | 'up'>, b: typeof a): number =>
	a.sides - b.sides || a.up - b.up || (a.id < b.id ? -1 : 1);

/** These dice of the table in that order. */
export const sortedDice = (pieces: readonly ShownPiece[]): ShownPiece[] =>
	pieces.toSorted((a, b) => inOrder({ ...a, ...a.die! }, { ...b, ...b.die! }));

/** Where each goes, in rows as near their own middle as there is room, clear of the `others`. */
export function sortDice(
	dice: readonly SortedDie[],
	room: SortRoom,
	others: readonly Lying[] = []
): Map<string, Place> {
	const widest = Math.max(...dice.map(({ width }) => width));
	const gap = widest * APART;
	const most = Math.min(ROW, Math.max(1, Math.floor(room.width / gap)));
	const rows = Math.ceil(dice.length / most);
	const inRow = Math.ceil(dice.length / rows);
	const ordered = [...dice].sort(inOrder);
	const places = ordered.map((_, i): Place => {
		const row = Math.floor(i / inRow);
		const here = Math.min(inRow, dice.length - row * inRow);
		return { x: ((i % inRow) - (here - 1) / 2) * gap, y: (row - (rows - 1) / 2) * gap };
	});
	const mean = (of: 'x' | 'y') => dice.reduce((sum, die) => sum + die[of], 0) / dice.length;
	/** Near enough to this that the rows are all in the room, or in its middle. */
	const within = (at: number, low: number, size: number, long: number) =>
		size < long ? low + size / 2 : Math.min(Math.max(at, low + long / 2), low + size - long / 2);
	const moved = MOVES.map(([dx, dy]) => ({
		x: within(mean('x') + dx * gap, room.left, room.width, inRow * gap),
		y: within(mean('y') + dy * gap, room.top, room.height, rows * gap)
	}));
	const free = ({ x, y }: Place) =>
		places.every((place) =>
			others.every(
				(other) =>
					Math.hypot(x + place.x - other.x, y + place.y - other.y) >
					((widest + other.width) / 2) * 1.2
			)
		);
	const middle = moved.find(free) ?? moved[0];
	return new Map(
		ordered.map(({ id }, i) => [id, { x: middle.x + places[i].x, y: middle.y + places[i].y }])
	);
}
