/**
 * The clock hand of a vote on a nomination: from the middle of the ring to the seat the count
 * has reached, turning clockwise from the nominated player and ending on them.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationVoteView } from '#lib/core/sync/room.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

/** What the board draws of a vote: the same on a phone, Public Town and the Storyteller's. */
export type ShownVote = Omit<NominationVoteView, 'voteId'>;

/** What a tap on the clock face does, on the Storyteller's board. */
export interface DialPress {
	icon: IconSlot;
	label: string;
	act: () => void;
}

interface Clock {
	vote: Pick<ShownVote, 'order' | 'counted' | 'nominee'>;
	/** Each seat's place, in percent of the board. */
	places: ReadonlyMap<SeatId, SeatPoint>;
	board: { width: number; height: number };
	/** A token's width in px: the hand stops at its rim. */
	size: number;
}

export interface ClockHand {
	/** Degrees clockwise from straight right; it only grows as the count goes on. */
	angle: number;
	/** In px, from the middle to the seat's rim. */
	length: number;
}

/** The middle of the ring, in percent of the board. */
export function ringMiddle(places: Iterable<SeatPoint>): SeatPoint {
	const all = [...places];
	if (!all.length) return { x: 50, y: 50 };
	const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
	return { x: middle(all.map((p) => p.x)), y: middle(all.map((p) => p.y)) };
}

/** Where the hand points: at the nominated player before the count starts. */
export function clockHand({ vote, places, board, size }: Clock): ClockHand | undefined {
	const middle = ringMiddle(places.values());
	const path = [vote.nominee, ...vote.order.slice(0, vote.counted)];
	let angle: number | undefined;
	let length = 0;
	for (const seatId of path) {
		const place = places.get(seatId);
		if (!place) continue;
		const dx = ((place.x - middle.x) / 100) * board.width;
		const dy = ((place.y - middle.y) / 100) * board.height;
		const turn = (Math.atan2(dy, dx) * 180) / Math.PI;
		// The next seat's direction, never back the way the hand came.
		angle = angle === undefined ? turn : angle + ((((turn - angle) % 360) + 360) % 360);
		length = Math.max(0, Math.hypot(dx, dy) - size / 2);
	}
	return angle === undefined ? undefined : { angle, length };
}

/** The votes so far, as the town counts them: a player it knows votes twice counts twice. */
export function votesShown(
	vote: Pick<ShownVote, 'order' | 'counted' | 'hands'>,
	seats: readonly { seatId: SeatId; votes?: number }[]
): number {
	const counted = new Set(vote.order.slice(0, vote.counted));
	return seats
		.filter((s) => counted.has(s.seatId) && vote.hands.includes(s.seatId))
		.reduce((sum, s) => sum + (s.votes ?? 1), 0);
}
