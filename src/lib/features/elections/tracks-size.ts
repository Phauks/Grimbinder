/**
 * How big an election game's boards, piles and failed votes are drawn (ElectionTracks), all in
 * shares of a place on a board: as wide as its box, so the ring can find the widest that stays
 * clear of its seats (SeatRing's `centreFit`).
 */
import type { ElectionRules } from '#lib/core/elections/rules.ts';
import type { MiddlePart } from '#lib/ui/seating/ring-room.ts';

export interface TracksSize {
	/** Places across and down, whatever they are for. */
	columns: number;
	rows: number;
	/** What the piles at the sides, the gaps and the edges take, in places. */
	sides: number;
}

/** A place, its gap and its share of the board's edges. */
const ACROSS = 1.07;
const DOWN = 1.64;
/** How tall a pile is, its count over it, in places. */
const PILE = 1.8;
/** The failed votes under the boards, in rem. */
const FOOT = 2.4;
/** The widest a place is, in rem. */
export const PLACE_MAX = 6.5;

export function tracksSize(rules: ElectionRules, quests: number, beside = false): TracksSize {
	const tracks = rules.election.policies?.tracks ?? [];
	const boards = tracks.length + (quests ? 1 : 0);
	const longest = Math.max(quests, ...tracks.map((track) => track.length));
	return {
		columns: longest * (beside ? boards : 1),
		rows: beside ? 1 : boards,
		sides: tracks.length ? 2.9 : 0.5
	};
}

/** How many places fit across its width. */
export const placesAcross = ({ columns, sides }: TracksSize): number => columns * ACROSS + sides;

/** What it takes of a box this wide, in px: the boards, and the piles at their sides. */
export function tracksParts(size: TracksSize, width: number, rem: number): MiddlePart[] {
	const place = Math.min(width / placesAcross(size), PLACE_MAX * rem);
	return [
		{ width: size.columns * ACROSS * place, height: size.rows * place * DOWN + FOOT * rem },
		{ width: placesAcross(size) * place, height: place * PILE }
	];
}

/** A small ring's middle, in rem: a pile, square there, with its count over it, and the failed votes. */
export const SMALL_PILE = 2.3;
const SMALL_COUNT = 0.5;
const SMALL_GAP = 0.4;
const SMALL_FAILS: MiddlePart = { width: 5.4, height: 3.9 };

/** What the piles and the failed votes take in the middle of a small ring, in px. */
export function pilesParts(piles: boolean, rem: number): MiddlePart[] {
	const fails = { width: SMALL_FAILS.width * rem, height: SMALL_FAILS.height * rem };
	if (!piles) return [fails];
	return [
		fails,
		{
			width: fails.width + 2 * (SMALL_PILE + SMALL_GAP) * rem,
			height: (SMALL_PILE + SMALL_COUNT) * rem
		}
	];
}
