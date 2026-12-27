/** The rim of a vote's clock: a mark for every player, where they sit. */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownVote } from './vote-clock.ts';

/** Not reached, a hand up, a hand counted, or passed with none up. */
export type RimState = 'waiting' | 'raised' | 'counted' | 'passed';

export interface RimMark {
	seatId: SeatId;
	/** Degrees clockwise from straight right. */
	angle: number;
	/** Its part of the rim: halfway to the player on each side. */
	from: number;
	to: number;
	state: RimState;
}

/** Everyone the count passes, clockwise. */
export function rimMarks(
	vote: Pick<ShownVote, 'order' | 'counted' | 'hands'>,
	angles: ReadonlyMap<SeatId, number>
): RimMark[] {
	const passed = new Set(vote.order.slice(0, vote.counted));
	const placed = vote.order
		.flatMap((seatId) => {
			const angle = angles.get(seatId);
			return angle === undefined ? [] : [{ seatId, angle: (angle + 360) % 360 }];
		})
		.sort((a, b) => a.angle - b.angle);
	return placed.map(({ seatId, angle }, i) => {
		const before = placed.at(i - 1)!.angle - (i === 0 ? 360 : 0);
		const after = placed[(i + 1) % placed.length].angle + (i + 1 === placed.length ? 360 : 0);
		const up = vote.hands.includes(seatId);
		return {
			seatId,
			angle,
			from: (before + angle) / 2,
			to: (angle + after) / 2,
			state: passed.has(seatId) ? (up ? 'counted' : 'passed') : up ? 'raised' : 'waiting'
		};
	});
}

/** How far from the middle a segment is drawn, of 50 at the clock's edge. */
const SEGMENT_AT = 43.4;
/** The gap at each end of a segment, in degrees. */
const GAP = 1.8;

/** A segment of the rim, as an SVG path round 0, 0. */
export function segmentPath({ from, to }: Pick<RimMark, 'from' | 'to'>): string {
	const at = (degrees: number) => {
		const turn = (degrees * Math.PI) / 180;
		return `${(SEGMENT_AT * Math.cos(turn)).toFixed(2)} ${(SEGMENT_AT * Math.sin(turn)).toFixed(2)}`;
	};
	const [start, end] = [from + GAP, to - GAP];
	return `M${at(start)}A${SEGMENT_AT} ${SEGMENT_AT} 0 ${end - start > 180 ? 1 : 0} 1 ${at(end)}`;
}

/** A bulb's size: smaller at a big table, so they never touch. */
export const bulbSize = (players: number) => Math.min(3.5, 90 / Math.max(players, 1));
