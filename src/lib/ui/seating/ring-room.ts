/**
 * How big a ring's tokens, names and marks can be before neighbours cover each other
 * (SeatRing): a table of 6 has room for large tokens with their marks under them; 20 players on
 * a phone have about a fingertip each.
 */
import type { BoardSize, SeatPoint } from './seat-layout.ts';

export interface RingRoom {
	/** A token's size, in px. */
	disc: number;
	/** The widest a name may be, in px; a longer one ends in "…". */
	name: number;
	/** No room for marks under the names: they go on the tokens' corners. */
	crowded: boolean;
	/** How wide the middle may be between the seats at its sides, in px. */
	centre: number;
}

/** The largest token, as a share of the board's shorter side. */
const DISC_SHARE = 0.14;
const DISC_MIN = 28;
const DISC_MAX = 96;
/** The name's height under its token, and a mark's under that, in px. */
const NAME = 14;
const MARK = 22;
/** Below this, tokens with marks under them would be too small to read. */
const ROOMY_DISC = 40;
const NAME_MAX = 144;
/** On a smaller board than this, marks under the names would reach into the middle. */
const ROOMY_BOARD = 340;
/** What a seat takes beside the middle, its mark included, and the space between. */
const SIDE_SEAT = 72;
const SIDE_GAP = 16;

export function ringRoom(points: readonly SeatPoint[], { width, height }: BoardSize): RingRoom {
	const at = points.map((p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height }));
	const gap =
		at.length < 2
			? Infinity
			: Math.min(
					...at.map((a, i) => {
						const b = at[(i + 1) % at.length];
						return Math.hypot(a.x - b.x, a.y - b.y);
					})
				);
	const largest = Math.min(DISC_MAX, Math.min(width, height) * DISC_SHARE);
	const crowded =
		Math.min(width, height) < ROOMY_BOARD || gap - NAME - MARK < Math.min(ROOMY_DISC, largest);
	const disc = Math.max(DISC_MIN, Math.min(largest, gap - NAME - (crowded ? 0 : MARK)));
	// Names reach past their tokens, but not into the next seat or off the board's side.
	const edge = at.length ? 2 * Math.min(...at.map((p) => Math.min(p.x, width - p.x))) : NAME_MAX;
	const inner = at.length ? Math.max(...at.map((p) => p.x)) - Math.min(...at.map((p) => p.x)) : 0;
	const centre = Math.max(0, inner - Math.max(disc, SIDE_SEAT) - SIDE_GAP);
	return { disc, crowded, centre, name: Math.max(disc, Math.min(NAME_MAX, gap, edge)) };
}
