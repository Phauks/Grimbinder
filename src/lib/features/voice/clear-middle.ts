/**
 * How big a shared screen can be in the middle of a board before it covers a seat
 * (BoardCentreCall): the widest 16 by 9 picture, with its name and buttons under it, that keeps
 * clear of every seat.
 */
import type { BoardSize, SeatPoint } from '#lib/ui/seating/seat-layout.ts';

/** The most and the least of the board's width it takes; seats dragged to the middle don't hide it. */
const MOST = 0.6;
const LEAST = 0.3;
/** The space kept from a seat, in px. */
const GAP = 8;

export function clearMiddle(
	points: readonly SeatPoint[],
	/** A seat's size, in px. */
	size: number,
	{ width, height }: BoardSize,
	/** What goes under the picture, in px. */
	under: number
): number {
	const room = points.map((point) => {
		const beside = Math.abs(point.x - 50) * (width / 100) - size / 2 - GAP;
		const over = Math.abs(point.y - 50) * (height / 100) - size / 2 - GAP;
		// Clear of a seat when it stays inside it either way.
		return Math.max(2 * beside, ((2 * over - under) * 16) / 9);
	});
	return Math.max(LEAST * width, Math.min(MOST * width, ...room));
}
