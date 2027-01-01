/**
 * Where what each player puts down lies (SeatRing's `down`): between their token and the middle
 * of the table, together as a trick is, each on its own player's side and as big as leaves every
 * one clear of the others and of the tokens.
 */
import type { RingRoom } from './ring-room.ts';
import type { BoardSize, SeatPoint } from './seat-layout.ts';

export interface PutDown {
	/** How wide each is, in px. */
	width: number;
	/** The middle of each, in seating order, as % of the board's width and height. */
	at: SeatPoint[];
}

/** How tall a card is for its width. */
export const CARD_TALL = 7 / 5;
/** The widest as a share of the board's shorter side, and its bounds, in px. */
const SHARE = 0.2;
const WIDEST = 112;
const NARROWEST = 30;
const STEP = 2;
/** Between two of them, or one and a token, in px. */
const GAP = 4;
/** A name and a mark under a token, in px. */
const NAME = 16;
const MARK = 24;
/** How far along the way to the seats they may lie, across and down, the closest together first. */
const SHARES = [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75];
const SPREADS = SHARES.flatMap((across) => SHARES.map((down) => [across, down] as const)).sort(
	(a, b) => a[0] + a[1] - b[0] - b[1]
);

interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

const apart = (a: Box, b: Box): boolean =>
	a.right + GAP <= b.left ||
	b.right + GAP <= a.left ||
	a.bottom + GAP <= b.top ||
	b.bottom + GAP <= a.top;

/** `wide` is how many times its own width each takes: more where a player puts two down. */
export function putDown(
	points: readonly SeatPoint[],
	{ width, height }: BoardSize,
	{ disc, crowded }: Pick<RingRoom, 'disc' | 'crowded'>,
	wide = 1
): PutDown {
	const middle = { x: width / 2, y: height / 2 };
	const seats = points.map((p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height }));
	const tokens = seats.map(({ x, y }) => ({
		left: x - disc / 2,
		right: x + disc / 2,
		top: y - disc / 2,
		bottom: y + disc / 2 + NAME + (crowded ? 0 : MARK)
	}));
	const boxAt = ({ x, y }: { x: number; y: number }, w: number): Box => ({
		left: x - (w * wide) / 2,
		right: x + (w * wide) / 2,
		top: y - (w * CARD_TALL) / 2,
		bottom: y + (w * CARD_TALL) / 2
	});
	/** Each on the line from the middle to its seat, as far along it as these shares say. */
	const placed = (across: number, down: number) =>
		seats.map((seat) => ({
			x: middle.x + (seat.x - middle.x) * across,
			y: middle.y + (seat.y - middle.y) * down
		}));
	const share = ({ x, y }: { x: number; y: number }): SeatPoint => ({
		x: width ? (x / width) * 100 : 50,
		y: height ? (y / height) * 100 : 50
	});
	const widest = Math.min(WIDEST, SHARE * Math.min(width, height));
	for (let w = widest; w > NARROWEST; w -= STEP)
		for (const [across, down] of SPREADS) {
			const at = placed(across, down);
			const boxes = at.map((p) => boxAt(p, w));
			if (
				boxes.every(
					(a, i) =>
						tokens.every((token) => apart(a, token)) && boxes.every((b, j) => j <= i || apart(a, b))
				)
			)
				return { width: w, at: at.map(share) };
		}
	return { width: NARROWEST, at: placed(0.55, 0.55).map(share) };
}
