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
	/** Crowded, but a small mark still fits under a name before the next seat. */
	underName: boolean;
	/** How wide the middle may be between the seats at its sides, in px. */
	centre: number;
	/** How tall the middle may be between the seats over and under it, in px. */
	centreHeight: number;
	/** The same for a narrow middle, such as a QR code: seats to its sides don't limit it. */
	coreHeight: number;
	/** The widest a middle whose height follows its width may be (`fit`), in px. */
	fitted: number;
	/** How far under the board's own middle it sits then, as the seats over it reach further in. */
	shift: number;
}

/** A part of the middle, across and down, in px, each part's own middle on the last one's. */
export interface MiddlePart {
	width: number;
	height: number;
}

/** The largest token, as a share of the board's shorter side. */
const DISC_SHARE = 0.14;
const DISC_MIN = 28;
const DISC_MAX = 96;
/** With faces in the seats (a call), the tokens are as big as the ring lets them be. */
const FACE_SHARE = 0.21;
const FACE_MAX = 176;
/** The name's height under its token, and a mark's under that, in px. */
const NAME = 14;
const MARK = 22;
const SMALL_MARK = 18;
/** Below this, tokens with marks under them would be too small to read. */
const ROOMY_DISC = 40;
const NAME_MAX = 144;
/** On a smaller board than this, marks under the names would reach into the middle. */
const ROOMY_BOARD = 340;
/** What a seat takes beside the middle, its mark included, and the space between. */
const SIDE_SEAT = 72;
const SIDE_GAP = 16;
/** A seat this near the board's middle line, as a share of its height, is beside the middle. */
const BESIDE = 0.3;
/** How wide a narrow middle is: a share of the board's shorter side, within these, in px. */
const CORE_SHARE = 0.45;
const CORE_MIN = 180;
const CORE_MAX = 250;

/** How finely `fit` is looked for, the least it gives, and what it leaves before a seat, in px. */
const FIT_STEP = 8;
const FIT_LEAST = 160;
const FIT_GAP = 4;
/** How far a seat reaches to its side: with what lies at its corner, in tokens, or its name, in px. */
const SEAT_SIDE = 0.8;
const NAME_SIDE = 40;

export function ringRoom(
	points: readonly SeatPoint[],
	{ width, height }: BoardSize,
	faces = false,
	/** What the middle is made of at a width. */
	fit?: (width: number) => readonly MiddlePart[]
): RingRoom {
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
	const largest = Math.min(
		faces ? FACE_MAX : DISC_MAX,
		Math.min(width, height) * (faces ? FACE_SHARE : DISC_SHARE)
	);
	// A face as big as the ring allows still stays under the toolbar.
	const top = faces && at.length ? 2 * Math.min(...at.map((p) => p.y)) : Infinity;
	const crowded =
		Math.min(width, height) < ROOMY_BOARD || gap - NAME - MARK < Math.min(ROOMY_DISC, largest);
	const disc = Math.max(DISC_MIN, Math.min(largest, top, gap - NAME - (crowded ? 0 : MARK)));
	// Names reach past their tokens, but not into the next seat or off the board's side.
	const edge = at.length ? 2 * Math.min(...at.map((p) => Math.min(p.x, width - p.x))) : NAME_MAX;
	const inner = at.length ? Math.max(...at.map((p) => p.x)) - Math.min(...at.map((p) => p.x)) : 0;
	// One or two people sit over and under the middle, which then has the board's whole width.
	const beside = at.some((p) => Math.abs(p.y - height / 2) < BESIDE * height);
	const centre = Math.max(
		0,
		beside ? inner - Math.max(disc, SIDE_SEAT) - SIDE_GAP : width - 2 * SIDE_GAP
	);
	// The middle sits on the board's own middle, so its nearer side sets how tall it may be.
	const mid = height / 2;
	const heightOf = (middle: number) =>
		2 *
		Math.max(
			0,
			Math.min(
				mid,
				...at
					.filter((p) => Math.abs(p.x - width / 2) < (middle + disc) / 2)
					.map((p) =>
						p.y < mid ? mid - p.y - disc / 2 - NAME - (crowded ? 0 : MARK) : p.y - disc / 2 - mid
					)
			)
		);
	const name = Math.max(disc, Math.min(NAME_MAX, gap, edge));
	const underName = gap - disc - NAME >= SMALL_MARK;
	const side = Math.max(disc * SEAT_SIDE, Math.min(name / 2, NAME_SIDE));
	/**
	 * How far down from the board's middle these must sit to clear the seats, and a mark this tall
	 * under each name, if they can.
	 */
	const shiftOf = (parts: readonly MiddlePart[], mark: number): number | undefined => {
		let least = -Infinity;
		let most = Infinity;
		for (const { width: wide, height: tall } of parts)
			for (const p of at) {
				if (Math.abs(p.x - width / 2) >= wide / 2 + side) continue;
				if (p.y < mid)
					least = Math.max(least, p.y + disc / 2 + NAME + mark + FIT_GAP + tall / 2 - mid);
				else most = Math.min(most, p.y - disc / 2 - FIT_GAP - tall / 2 - mid);
			}
		return least <= most ? Math.min(Math.max(0, least), most) : undefined;
	};
	let fitted = centre;
	let shift = 0;
	if (fit) {
		const mark = crowded ? (underName ? SMALL_MARK : 0) : MARK;
		while (fitted > FIT_LEAST && shiftOf(fit(fitted), mark) === undefined) fitted -= FIT_STEP;
		// With no room for both, it clears the names sooner than the marks some of them have.
		shift = shiftOf(fit(fitted), mark) ?? shiftOf(fit(fitted), 0) ?? 0;
	}
	const core = Math.min(CORE_MAX, Math.max(CORE_MIN, CORE_SHARE * Math.min(width, height)));
	return {
		disc,
		crowded,
		underName,
		centre,
		centreHeight: heightOf(centre),
		fitted,
		shift,
		coreHeight: heightOf(Math.min(core, centre)),
		name
	};
}
