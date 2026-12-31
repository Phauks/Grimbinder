/**
 * The board's box maths (GrimoireBoard): converting seat points between % of the board and
 * pixels, where a tether leaves a token, each seat's name box, and the boxes a seat's
 * reminders and the corner's script name keep clear of. Pixels unless a name says %.
 */
import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
import { statsBox, type StatsRoom } from '#lib/ui/seating/stats-room.ts';
import { cornerRoom } from './corner-room.ts';
import { nameBox, placeNames, type Box, type NamePlace } from './name-placement.ts';

export interface BoardSize {
	width: number;
	height: number;
}

/** A point in % of the board, in pixels. */
export function toPx(p: SeatPoint, board: BoardSize): { x: number; y: number } {
	return { x: (p.x / 100) * board.width, y: (p.y / 100) * board.height };
}

/** A point in pixels, in % of the board. */
export function toPercent(p: { x: number; y: number }, board: BoardSize): SeatPoint {
	return { x: (p.x / board.width) * 100, y: (p.y / board.height) * 100 };
}

/** The point on a seat's rim facing `to`, in % of the board (where a tether starts). */
export function rimToward(
	seat: SeatPoint,
	to: SeatPoint,
	board: BoardSize,
	size: number
): SeatPoint {
	const a = toPx(seat, board);
	const b = toPx(to, board);
	const d = Math.hypot(b.x - a.x, b.y - a.y);
	if (d < 1) return seat;
	const r = Math.min(size / 2, d);
	return toPercent({ x: a.x + ((b.x - a.x) / d) * r, y: a.y + ((b.y - a.y) / d) * r }, board);
}

export interface NameBoxesInput {
	/** Each seat's name as shown ("Seat N" when unnamed), in seating order. */
	names: string[];
	/** Seat centres, in % of the board. */
	seats: SeatPoint[];
	/** Token size. */
	size: number;
	/** The board's spacing unit. */
	unit: number;
	/** The root font size. */
	rootFont: number;
	board: BoardSize;
}

/** Each seat's name, its box in px (the badge: 0.8rem text, padding and border). */
export function nameBoxes(input: NameBoxesInput): { place: NamePlace; box: Box }[] {
	const { names, size, unit, rootFont, board } = input;
	if (board.width <= 0 || board.height <= 0) return [];
	const font = rootFont * 0.8;
	const lineHeight = Math.ceil(font * 1.2 + font * 0.3 + 2);
	const widths = names.map((name) =>
		Math.min(size + 2 * unit, name.length * font * 0.55 + font + 2)
	);
	const centres = input.seats.map((p) => toPx(p, board));
	const places = placeNames({
		seats: centres,
		size,
		widths,
		height: lineHeight,
		obstacles: [],
		board
	});
	return places.map((place, i) => ({
		place,
		box: nameBox(centres[i], place, size, widths[i], lineHeight)
	}));
}

/**
 * The nomination marks' pill over a token's top left rim, as RimPill draws it: two marks, each
 * three tenths of the token and never under 1.25 units, an eighth of a unit apart and round them.
 */
export function nominationPill(centre: { x: number; y: number }, size: number, unit: number): Box {
	const mark = Math.max(1.25 * unit, 0.3 * size);
	const w = 2 * mark + 0.375 * unit;
	const h = mark + 0.25 * unit;
	return { x: centre.x - 0.14 * size - w / 2, y: centre.y - 0.58 * size + h / 2, w, h };
}

/**
 * What the corner's script name keeps clear of: every token, with the name pill straddling
 * its lower rim (PlayerNameMark) lowered by the badge offset, every name box and the stats under
 * them.
 */
export function cornerObstacles(
	seats: SeatPoint[],
	names: ({ box: Box } | undefined)[],
	size: number,
	nameOffset: number,
	board: BoardSize,
	stats?: StatsRoom
): Box[] {
	return seats.flatMap((p, i) => {
		const c = toPx(p, board);
		const name = names[i]?.box;
		const reach = (stats?.pronouns?.[i] ? 0.2 : 0.1) + nameOffset;
		const token = { x: c.x, y: c.y + (reach / 2) * size, w: size, h: (1 + reach) * size };
		const under = stats && statsBox(c, size, stats);
		return [token, ...(name ? [name] : []), ...(under ? [under] : [])];
	});
}

/**
 * How wide the corner's script name may be for a given height (corner-room.ts), clear of
 * `obstacles` (cornerObstacles); the name sits 4px in.
 */
export function cornerFit(obstacles: Box[], board: BoardSize): (height: number) => number {
	return (height) => cornerRoom(obstacles, board, height + 4, 4 + 8);
}

export interface AvoidInput {
	/** The seat's centre, in px. */
	centre: { x: number; y: number };
	size: number;
	/** Whether the token shows a character (its name is then a badge on the rim). */
	hasFace: boolean;
	/** The name box, used when the seat has no character. */
	name: Box | undefined;
	/** The badge offset (Board and tokens). */
	nameOffset: number;
	/** The seat has pronouns under its name, in the same pill. */
	pronouns?: boolean;
	/** The player's stats under the name (statsBox), in a game that keeps some. */
	stats?: Box;
}

/**
 * What a seat's reminders keep off: its name, and the space round its token kept for its
 * controls, whether they show or not (Trevor, 2026-11-13: "we have reserved areas around the
 * characters for certain controls"), so a mark appearing never lands on a reminder: a dead
 * seat's skull (SeatDisc), the note mark, and the marks over the top rim (SeatToken).
 */
export function avoidBoxes(input: AvoidInput): Box[] {
	const { centre: c, size } = input;
	const out: Box[] = [];
	if (!input.hasFace) {
		if (input.name) out.push(input.name);
	} else {
		// The badge pill straddles the token's lower rim (PlayerNameMark).
		const h = input.pronouns ? 0.285 : 0.18;
		const top = 0.41 + input.nameOffset;
		out.push({ x: c.x, y: c.y + (top + h / 2) * size, w: 0.9 * size, h: h * size });
	}
	if (input.stats) out.push(input.stats);
	// The dead skull, lower left.
	out.push({ x: c.x - 0.41 * size, y: c.y + 0.37 * size, w: 0.38 * size, h: 0.38 * size });
	// The note mark, lower right.
	out.push({ x: c.x + 0.39 * size, y: c.y + 0.39 * size, w: 0.3 * size, h: 0.3 * size });
	// The nomination pill, top left: two marks reaching past the token's left edge (RimPill).
	out.push({ x: c.x - 0.44 * size, y: c.y - 0.43 * size, w: 0.62 * size, h: 0.32 * size });
	// The orphan warning, top middle.
	out.push({ x: c.x + 0.05 * size, y: c.y - 0.49 * size, w: 0.3 * size, h: 0.3 * size });
	// The avatar, top right.
	out.push({ x: c.x + 0.39 * size, y: c.y - 0.39 * size, w: 0.3 * size, h: 0.3 * size });
	return out;
}

/** A measured box on the board; 0 width means it isn't shown. */
export interface Measured {
	w: number;
	h: number;
}

export interface KeepClearInput {
	/** The Fabled and Loric, top left. */
	edge: Measured;
	/** The day timer, top right; undefined when it isn't shown. */
	timer: Measured | undefined;
	/** The script's name, lower left on a player's grim; undefined on the Storyteller's board. */
	title?: Measured;
	board: BoardSize;
}

/** What every reminder keeps clear of, so those stay clear and tappable; 12px of margin. */
export function keepClear(input: KeepClearInput): Box[] {
	const { edge, timer, title, board } = input;
	const out: Box[] = [];
	if (edge.w > 0) out.push({ x: edge.w / 2, y: edge.h / 2, w: edge.w + 12, h: edge.h + 12 });
	if (timer && timer.w > 0)
		out.push({ x: board.width - timer.w / 2, y: timer.h / 2, w: timer.w + 12, h: timer.h + 12 });
	if (title && title.w > 0)
		out.push({ x: title.w / 2, y: board.height - title.h / 2, w: title.w + 12, h: title.h + 12 });
	return out;
}
