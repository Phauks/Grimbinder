/**
 * The clock hand of a vote on a nomination: from the middle of the ring to the seat the count
 * has reached, turning clockwise from the nominated player and ending on them.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import { countedHands, votesOfHands, type NominationVoteView } from '#lib/core/sync/room.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

/** How long the clock hand rests on each player. */
export const STEP_MS = 1000;

/** What the board draws of a vote: the same on a phone, Public Town and the Storyteller's. */
export type ShownVote = Omit<NominationVoteView, 'voteId'> & { voteId?: string };

/** What a tap on the clock face does, on the Storyteller's board. */
export interface DialPress {
	icon: IconSlot;
	label: string;
	act: () => void;
	/** Not yet: the 3, 2, 1 is still running. */
	disabled?: boolean;
}

interface Clock {
	vote: Pick<ShownVote, 'order' | 'counted' | 'nominee'>;
	/** Each seat's place, in percent of the board. */
	places: ReadonlyMap<SeatId, SeatPoint>;
	board: { width: number; height: number };
	/** A token's width in px: the hand stops short of the nearest one. */
	size: number;
}

export interface ClockHand {
	/** Degrees clockwise from straight right; it only grows as the count goes on. */
	angle: number;
	/**
	 * In px, from the middle to just short of the nearest seat, so it is as long on every seat it
	 * points at (Trevor, 2026-12-24: it "feels weird because the length of the line towards
	 * players constantly changes").
	 */
	length: number;
}

/** The middle of the ring, in percent of the board. */
export function ringMiddle(places: Iterable<SeatPoint>): SeatPoint {
	const all = [...places];
	if (!all.length) return { x: 50, y: 50 };
	const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
	return { x: middle(all.map((p) => p.x)), y: middle(all.map((p) => p.y)) };
}

interface Px {
	x: number;
	y: number;
}

/** A place in px, from percent of the board. */
export function onBoard({ x, y }: SeatPoint, board: Clock['board']): Px {
	return { x: (x / 100) * board.width, y: (y / 100) * board.height };
}

const distance = (a: Px, b: Px) => Math.hypot(b.x - a.x, b.y - a.y);
function towards(from: Px, to: Px): Px {
	const length = distance(from, to) || 1;
	return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

export interface NominationArrow {
	/** Its line, as an SVG path in the board's px, and the points of its head. */
	line: string;
	head: string;
	/** The line's width in px. */
	width: number;
}

/**
 * The arrow from who nominated to who was nominated (Trevor's pick, 2026-12-24: "One arrow across
 * the board"): from rim to rim, bending round the clock (`dial` px wide, at `middle`) where the
 * straight way would run under it.
 */
export function nominationArrow(
	from: Px,
	to: Px,
	{ middle, dial, size }: { middle: Px; dial: number; size: number }
): NominationArrow {
	const rim = size * 0.56;
	const width = Math.max(5, size * 0.085);
	const tip = width * 2.1;
	const half = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
	const across = towards(from, to);
	const away = distance(middle, half);
	// Straight through the middle, either side is as good.
	const out = away < 1 ? { x: -across.y, y: across.x } : towards(middle, half);
	const clear = dial / 2 + size * 0.35;
	// A curve reaches half as far out as its control point, from the middle of its ends.
	const reach = away >= clear ? away : 2 * clear - away;
	const bend = { x: middle.x + out.x * reach, y: middle.y + out.y * reach };
	const leaves = towards(from, bend);
	const lands = towards(bend, to);
	const start = { x: from.x + leaves.x * rim, y: from.y + leaves.y * rim };
	const end = { x: to.x - lands.x * rim, y: to.y - lands.y * rim };
	const neck = { x: end.x - lands.x * tip, y: end.y - lands.y * tip };
	const side = tip * 0.72;
	const at = (p: Px) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
	return {
		line: `M${at(start)}Q${at(bend)} ${at(neck)}`,
		head: [
			end,
			{ x: neck.x - lands.y * side, y: neck.y + lands.x * side },
			{ x: neck.x + lands.y * side, y: neck.y - lands.x * side }
		]
			.map(at)
			.join(' '),
		width
	};
}

/** Where the hand points: at the nominated player before the count starts. */
export function clockHand({ vote, places, board, size }: Clock): ClockHand | undefined {
	const middle = onBoard(ringMiddle(places.values()), board);
	const path = [vote.nominee, ...vote.order.slice(0, vote.counted)];
	let angle: number | undefined;
	for (const seatId of path) {
		const place = places.get(seatId);
		if (!place) continue;
		const { x, y } = onBoard(place, board);
		const turn = (Math.atan2(y - middle.y, x - middle.x) * 180) / Math.PI;
		// The next seat's direction, never back the way the hand came.
		angle = angle === undefined ? turn : angle + ((((turn - angle) % 360) + 360) % 360);
	}
	if (angle === undefined) return undefined;
	const nearest = Math.min(...[...places.values()].map((p) => distance(middle, onBoard(p, board))));
	return { angle, length: Math.max(0, nearest - size * 0.62) };
}

/** The votes so far, each counted hand as many as it is worth. */
export function votesShown(vote: Pick<ShownVote, 'order' | 'counted' | 'hands' | 'worth'>): number {
	return votesOfHands(vote, countedHands(vote));
}
