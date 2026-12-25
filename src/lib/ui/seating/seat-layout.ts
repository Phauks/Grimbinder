/**
 * Where seats sit on screen. Real tables are rarely exact circles: people leave gaps, sit
 * unevenly, or share a couch. A layout starts from a ring (an oval filling the screen or a
 * true circle), adds empty gaps between neighbours, and lets any seat be placed by hand,
 * which is how seats are pulled into small groups.
 *
 * A seat can also have a spot on the room map (room-map.ts, plan M105): seat N always sits
 * on the spot for seat N, in every game played in that room.
 *
 * Seating order (who neighbours whom) is game data and never changes here: a layout only
 * says where each seat is drawn. Pure TypeScript with no game imports, so the Storyteller's
 * grimoire and the player's view share it. Seats are plain string ids.
 */
import {
	EMPTY_ROOM_MAP,
	isEmptyMap,
	parseRoomMap,
	spotFor,
	spotSeat,
	type RoomMap
} from './room-map.ts';
import { laidOut, PICTURE_BOARD } from './room-templates.ts';
import { reachBelow, tokenShare, type StatsRoom } from './stats-room.ts';

export type SeatShape = 'oval' | 'circle';

/** A point as percentages of the board's width and height (0 to 100). */
export interface SeatPoint {
	x: number;
	y: number;
}

export interface SeatLayout {
	shape: SeatShape;
	/** Empty places on the ring after a seat (clockwise), by seat id. */
	gaps: Readonly<Record<string, number>>;
	/**
	 * Seats placed by hand in this game, by seat id: before a spot on the map. Other seats
	 * sit on their spot, or on the ring.
	 */
	placed: Readonly<Record<string, SeatPoint>>;
	/** The room: seat spots, by seat number, and blockers drawn under the seats. */
	map: RoomMap;
}

/** The board's size in pixels, needed to draw a true circle and to size tokens. */
export interface BoardSize {
	width: number;
	height: number;
}

export const DEFAULT_SEAT_LAYOUT: SeatLayout = {
	shape: 'oval',
	gaps: {},
	placed: {},
	map: EMPTY_ROOM_MAP
};

/**
 * Whether the seat `index` places into the seating order (`seatId`) is drawn on the ring:
 * not placed by hand, with no spot on the map.
 */
export function onRing(layout: SeatLayout, seatId: string, index: number): boolean {
	return !layout.placed[seatId] && !spotFor(layout.map, index + 1);
}

/** The layout with every seat on the ring, the blockers still drawn. */
export function ringOnly(layout: SeatLayout): SeatLayout {
	return { ...layout, placed: {}, map: { ...layout.map, spots: [] } };
}

/** The most empty places allowed after one seat. */
const MAX_GAP = 3;

/** The ring's radius, as a share of the board's width and height (or its shorter side). */
const RING = 0.41;
/** Hand-placed seats keep their centre this far inside the board's edges. */
const EDGE = 6;

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** Rounds to one decimal place, so saved layouts stay small and stable. */
const tidy = (n: number) => Math.round(n * 10) / 10;

/** Ring places in use: one per seat plus the gaps after seats that are still here. */
function ringSlots(seatIds: readonly string[], layout: SeatLayout): number[] {
	const starts: number[] = [];
	let slot = 0;
	for (const id of seatIds) {
		starts.push(slot);
		slot += 1 + (layout.gaps[id] ?? 0);
	}
	starts.push(slot);
	return starts;
}

/** Steps used to measure the ring's length. */
const RING_STEPS = 720;

/**
 * The ring's angle (0 at the top, clockwise, in radians) for each share of the way round,
 * measured on screen: places an equal distance apart along the ring, so an oval's gaps look
 * the same all round (Trevor, 2026-10-17). Equal angles would bunch seats at the long ends.
 */
function ringAngles(rx: number, ry: number, board: BoardSize): (share: number) => number {
	const a = (rx / 100) * board.width;
	const b = (ry / 100) * board.height;
	if (!(a > 0 && b > 0) || Math.abs(a - b) < 0.5) return (share) => share * 2 * Math.PI;
	// Cumulative length at each step, from the top going clockwise.
	const length = [0];
	for (let i = 1; i <= RING_STEPS; i++) {
		const t0 = ((i - 1) / RING_STEPS) * 2 * Math.PI;
		const t1 = (i / RING_STEPS) * 2 * Math.PI;
		const dx = a * (Math.sin(t1) - Math.sin(t0));
		const dy = b * (Math.cos(t0) - Math.cos(t1));
		length.push(length[i - 1] + Math.hypot(dx, dy));
	}
	const total = length[RING_STEPS];
	return (share) => {
		const want = (((share % 1) + 1) % 1) * total;
		let low = 0;
		let high = RING_STEPS;
		while (high - low > 1) {
			const mid = (low + high) >> 1;
			if (length[mid] <= want) low = mid;
			else high = mid;
		}
		const part = (want - length[low]) / (length[high] - length[low] || 1);
		return ((low + part) / RING_STEPS) * 2 * Math.PI;
	};
}

/** The ring's radii, as % of the board's width and height. */
function ringRadii(shape: SeatShape, board: BoardSize): { rx: number; ry: number } {
	if (shape === 'circle' && board.width > 0 && board.height > 0) {
		const radius = RING * Math.min(board.width, board.height);
		return { rx: (radius / board.width) * 100, ry: (radius / board.height) * 100 };
	}
	return { rx: RING * 100, ry: RING * 100 };
}

/** A board's width ÷ height, rounded so a resize by a pixel or two changes nothing. */
export function boardAspect(board: BoardSize): number | undefined {
	if (!(board.width > 0 && board.height > 0)) return undefined;
	return Math.round((board.width / board.height) * 100) / 100;
}

/** Reads a shared board shape (width ÷ height), or nothing when it isn't a sensible one. */
export function parseAspect(value: unknown): number | undefined {
	return isNumber(value) && value >= 0.2 && value <= 5 ? value : undefined;
}

/**
 * Where each seat is drawn, in seating order. `spacedFor` is the shape (width ÷ height) of
 * the board whose clock positions to keep: the Storyteller's, on a player's screen (Trevor,
 * 2026-10-27), so seat 3 sits at the same place round the ring on every device while the
 * ring still fills this one. Left out, seats are spaced for this board.
 */
export function seatPoints(
	seatIds: readonly string[],
	layout: SeatLayout,
	board: BoardSize,
	spacedFor?: number
): SeatPoint[] {
	const starts = ringSlots(seatIds, layout);
	const total = Math.max(starts[seatIds.length], 1);
	const { rx, ry } = ringRadii(layout.shape, board);
	// In pixels on a notional board 1000 high, as ringAngles treats a ring within half a
	// pixel of round as a circle.
	const spacing = spacedFor ? { width: spacedFor * 1000, height: 1000 } : board;
	const spaced = spacedFor ? ringRadii(layout.shape, spacing) : { rx, ry };
	const angleAt = ringAngles(spaced.rx, spaced.ry, spacing);
	// Place 0 at the top, clockwise.
	return seatIds.map((id, i) => {
		if (layout.placed[id]) return layout.placed[id];
		const spot = spotFor(layout.map, i + 1);
		if (spot) return spot.at;
		const t = angleAt(starts[i] / total);
		return { x: 50 + rx * Math.sin(t), y: 50 - ry * Math.cos(t) };
	});
}

/** The largest box of `aspect` (width ÷ height) that fits on `board`, centred on it. */
export function fitAspect(board: BoardSize, aspect: number): BoardSize {
	if (!(board.width > 0 && board.height > 0 && aspect > 0)) return board;
	const width = Math.min(board.width, board.height * aspect);
	return { width, height: width / aspect };
}

/** Points in % of a box centred on `board`, in % of the board itself. */
export function centredIn(
	points: readonly SeatPoint[],
	box: BoardSize,
	board: BoardSize
): SeatPoint[] {
	if (!(board.width > 0 && board.height > 0)) return [...points];
	const left = (board.width - box.width) / 2;
	const top = (board.height - box.height) / 2;
	return points.map((p) => ({
		x: ((left + (p.x / 100) * box.width) / board.width) * 100,
		y: ((top + (p.y / 100) * box.height) / board.height) * 100
	}));
}

/** A point in % of `board` as a point in % of the box centred on it (centredIn undone). */
export function inBox(point: SeatPoint, box: BoardSize, board: BoardSize): SeatPoint {
	if (!(box.width > 0 && box.height > 0)) return { ...point };
	const left = (board.width - box.width) / 2;
	const top = (board.height - box.height) / 2;
	return {
		x: (((point.x / 100) * board.width - left) / box.width) * 100,
		y: (((point.y / 100) * board.height - top) / box.height) * 100
	};
}

/**
 * Where a point on a shared grim (sharedSeats) is on the Storyteller's board, as its layout
 * keeps a seat placed by hand: a phone moving its own seat (Trevor, 2026-10-31).
 */
export function sharedPlace(
	point: SeatPoint,
	board: BoardSize,
	aspect: number | undefined,
	fit: boolean
): SeatPoint {
	return aspect && fit ? inBox(point, fitAspect(board, aspect), board) : { ...point };
}

/**
 * Where a shared grim (a player's Grim tab, Public Town) draws its seats, and their size
 * (Trevor, 2026-10-27): at the places round the ring of the Storyteller's board, whose shape
 * is `aspect`, filling this board, or with `fit` in a box of the board's own shape, centred.
 * Tokens follow the Token size setting; each seat keeps `unit` px clear of the edge, as on
 * the board.
 */
export function sharedSeats(
	seats: readonly { seatId: string }[],
	layout: SeatLayout,
	board: BoardSize,
	aspect: number | undefined,
	fit: boolean,
	preferences: { tokenAppearance: { tokenScale: number } },
	/** The controls in the board's top right, which the ring keeps clear of (clearOfCorner). */
	corner?: { w: number; h: number },
	stats?: StatsRoom,
	unit = 16
): { size: number; points: SeatPoint[] } {
	const seatIds = seats.map((s) => s.seatId);
	const scale = preferences.tokenAppearance.tokenScale;
	const box = aspect && fit ? fitAspect(board, aspect) : board;
	const size = seatTokenSize(seatIds, layout, box, scale, stats);
	const edge = size / 2 + unit;
	const below = Math.max(edge, reachBelow(size, stats) + unit);
	const onBoard = (l: SeatLayout) =>
		centredIn(keepInside(seatPoints(seatIds, l, box, aspect), box, edge, edge, below), box, board);
	const points = onBoard(layout);
	if (!corner) return { size, points };
	const ring = onBoard(ringOnly(layout));
	const rung = seatIds.map((id, i) => onRing(layout, id, i));
	return { size, points: clearOfCorner(points, rung, ring, board, corner, size / 2) };
}

/**
 * Points pulled in so that something `margin` px from its centre to its edge stays on the
 * board: on a narrow phone the ring would otherwise put tokens past the screen edge. `across`
 * is the margin at the sides, where it is more, and `below` the one at the foot (a player's stats
 * hang under their token).
 */
export function keepInside(
	points: readonly SeatPoint[],
	board: BoardSize,
	margin: number,
	across = margin,
	below = margin
): SeatPoint[] {
	const clamp = (v: number, size: number, keep: number, end = keep) => {
		if (size <= 0) return v;
		const m = Math.min(50, (keep / size) * 100);
		return Math.min(100 - Math.min(50, (end / size) * 100), Math.max(m, v));
	};
	return points.map((p) => ({
		x: clamp(p.x, board.width, across),
		y: clamp(p.y, board.height, margin, below)
	}));
}

/**
 * Brings the ring's top down just far enough that no seat on it sits under `corner`, a box
 * in the board's top right (the day timer and the buttons beside it), so every seat stays
 * tappable. The ring's bottom stays put, so neighbours keep their order and spacing; seats
 * placed by hand (`onRing` false) stay where they were put. `radius` is a token's half-width
 * plus the margin to keep, in pixels.
 */
export function clearOfCorner(
	points: readonly SeatPoint[],
	onRing: readonly boolean[],
	/**
	 * Every seat's place on the ring, as if none were placed by hand, so moving a seat off
	 * the ring never moves the rest.
	 */
	ring: readonly SeatPoint[],
	board: BoardSize,
	corner: { w: number; h: number },
	radius: number
): SeatPoint[] {
	const { width, height } = board;
	if (width <= 0 || height <= 0 || corner.w <= 0 || corner.h <= 0) return [...points];
	const left = width - corner.w;
	let top = 0;
	ring.forEach((p) => {
		const x = (p.x / 100) * width;
		const y = (p.y / 100) * height;
		if (x + radius <= left || y - radius >= corner.h) return;
		// With the ring squashed from `top` down, this seat's y is top + y(1 - top/height).
		top = Math.max(top, (corner.h + radius - y) / (1 - y / height));
	});
	// Never more than a quarter of the board: past that the corner is better overlapping.
	const t = (Math.min(top, height / 4) / height) * 100;
	if (t <= 0) return [...points];
	return points.map((p, i) => (onRing[i] ? { x: p.x, y: t + p.y * (1 - t / 100) } : p));
}

/**
 * The token size that fits seats on the room's spots, in pixels: a couch seats people closer
 * than the ring does. The closest quarter of the seats decide, so two spots pushed together
 * by hand don't shrink the whole table.
 */
function spotSpacing(
	seatIds: readonly string[],
	layout: SeatLayout,
	board: BoardSize,
	stats: StatsRoom | undefined
): number {
	if (!seatIds.some((_, i) => spotFor(layout.map, i + 1))) return Infinity;
	const px = seatPoints(seatIds, layout, board).map((p) => ({
		x: (p.x / 100) * board.width,
		y: (p.y / 100) * board.height
	}));
	const nearest = px
		.map((p) => Math.min(...px.filter((q) => q !== p).map((q) => Math.hypot(p.x - q.x, p.y - q.y))))
		.sort((a, b) => a - b);
	// Side by side, tokens need no room between them for a name, only for a second row of stats.
	const share = Math.min(0.95, tokenShare(stats) + 0.23);
	return (nearest[Math.floor(nearest.length / 4)] ?? Infinity) * share;
}

/** A token size in pixels that keeps neighbours on the ring and on the room's spots from overlapping. */
export function seatTokenSize(
	seatIds: readonly string[],
	layout: SeatLayout,
	board: BoardSize,
	/** The user's token size setting: grows or shrinks tokens, but never past the spacing. */
	scale = 1,
	/** The players' stats under the names, which need room between neighbours too. */
	stats?: StatsRoom
): number {
	const { width, height } = board;
	if (width <= 0 || height <= 0) return 56;
	const total = ringSlots(seatIds, layout)[seatIds.length];
	let a = RING * width;
	let b = RING * height;
	if (layout.shape === 'circle') a = b = RING * Math.min(width, height);
	// The ellipse's perimeter (Ramanujan), shared between the places on the ring, leaving
	// room for the name under each token.
	const h = ((a - b) / (a + b)) ** 2;
	const perimeter = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
	const ringSpacing = (perimeter / Math.max(total, 1)) * tokenShare(stats);
	const bySpacing = Math.min(ringSpacing, spotSpacing(seatIds, layout, board, stats));
	const byBoard = Math.min(width, height) * 0.2;
	const fit = Math.max(44, Math.min(96, bySpacing, byBoard));
	return Math.round(Math.max(44, Math.min(fit * scale, Math.max(fit, bySpacing))));
}

/**
 * A reminder token's diameter in pixels for a seat token of `tokenSize`, as the board draws
 * it: half the token, kept between 30 and 48px, times the user's Reminder size setting.
 */
export function reminderTokenSize(tokenSize: number, scale = 1): number {
	return Math.round(Math.max(30, Math.min(48, tokenSize * 0.5)) * scale);
}

/** Sets the empty places after a seat, from 0 to `MAX_GAP`. */
export function withGap(layout: SeatLayout, seatId: string, gap: number): SeatLayout {
	const gaps = { ...layout.gaps };
	const n = clamp(Math.round(gap), 0, MAX_GAP);
	if (n === 0) delete gaps[seatId];
	else gaps[seatId] = n;
	return { ...layout, gaps };
}

/** Places a seat by hand in this game, kept inside the board, before any spot it has. */
export function withPlaced(layout: SeatLayout, seatId: string, point: SeatPoint): SeatLayout {
	return {
		...layout,
		placed: {
			...layout.placed,
			[seatId]: {
				x: tidy(clamp(point.x, EDGE, 100 - EDGE)),
				y: tidy(clamp(point.y, EDGE, 100 - EDGE))
			}
		}
	};
}

/**
 * Two players swap places (the Matron): each takes the other's hand-placed spot and gap, as
 * the places stay where they are and only who sits in them changes.
 */
export function swapPlaces(layout: SeatLayout, a: string, b: string): SeatLayout {
	const swap = <T>(entries: Readonly<Record<string, T>>) => {
		const out = { ...entries };
		delete out[a];
		delete out[b];
		if (entries[b] !== undefined) out[a] = entries[b];
		if (entries[a] !== undefined) out[b] = entries[a];
		return out;
	};
	return {
		...layout,
		placed: swap(layout.placed),
		gaps: swap(layout.gaps)
	};
}

/**
 * Seat `index` (its place in the seating order, `seatId`) is dropped onto spot `spotId`: it
 * sits there in every game now, no longer placed by hand. A spot it had takes the seat the
 * dropped-on spot was for.
 */
export function withSpot(
	layout: SeatLayout,
	seatId: string,
	index: number,
	spotId: string
): SeatLayout {
	const placed = { ...layout.placed };
	delete placed[seatId];
	return { ...layout, placed, map: spotSeat(layout.map, spotId, index + 1) };
}

/**
 * A changed map: a seat whose spot is gone stays where it was drawn, placed by hand there,
 * so the table keeps its shape.
 */
export function withMap(layout: SeatLayout, map: RoomMap, seating: readonly string[]): SeatLayout {
	let placed = { ...layout.placed };
	seating.forEach((id, i) => {
		const was = spotFor(layout.map, i + 1);
		if (was && !spotFor(map, i + 1) && !placed[id]) placed = { ...placed, [id]: was.at };
	});
	return { ...layout, map, placed };
}

/**
 * The layout with each seat on a spot placed by hand there and no map: for a screen that
 * draws no room map (a player's phone).
 */
export function spotsPlaced(layout: SeatLayout, seating: readonly string[]): SeatLayout {
	if (isEmptyMap(layout.map)) return layout;
	const placed = { ...layout.placed };
	seating.forEach((id, i) => {
		const spot = spotFor(layout.map, i + 1);
		if (spot && !placed[id]) placed[id] = spot.at;
	});
	return { ...layout, placed, map: EMPTY_ROOM_MAP };
}

/**
 * The layout as it is drawn on `board`: a room that still has its ready-made layout is laid
 * out for these seats (room-templates.ts). Every screen that draws a layout draws this one.
 */
export function drawnLayout(
	layout: SeatLayout,
	seating: readonly string[],
	board: BoardSize
): SeatLayout {
	const map = laidOut(layout.map, seating.length, board);
	return map === layout.map ? layout : { ...layout, map };
}

/** A new game's layout in a remembered room: every seat on its spot. */
export function inRoom(map: RoomMap): SeatLayout {
	return { ...DEFAULT_SEAT_LAYOUT, map };
}

/**
 * The layout moved into another room: its map, with each seat that has a spot there on it. A
 * seat placed by hand with no spot there stays where it is.
 */
export function movedInto(
	layout: SeatLayout,
	map: RoomMap,
	seating: readonly string[]
): SeatLayout {
	// As drawn for these seats: a ready-made layout, or a room grown to fit, has a place for all.
	const drawn = laidOut(map, seating.length, PICTURE_BOARD);
	const placed = Object.fromEntries(
		Object.entries(layout.placed).filter(([id]) => !spotFor(drawn, seating.indexOf(id) + 1))
	);
	return { ...layout, map, placed };
}

/**
 * Whether `after` is `before` turned round the table (everyone moved the same number of
 * places), and not the same order.
 */
export function isRotation(before: readonly string[], after: readonly string[]): boolean {
	const n = before.length;
	if (n !== after.length || n < 2) return false;
	const shift = after.indexOf(before[0]);
	if (shift <= 0) return false;
	return before.every((id, i) => after[(i + shift) % n] === id);
}

/**
 * After the players rotate round the table, the places stay where they were: whoever now
 * sits in a hand-placed spot (or before a gap) takes that spot. Positions belong to the
 * place in the seating order, not to the player.
 */
export function followSeating(
	layout: SeatLayout,
	before: readonly string[],
	after: readonly string[]
): SeatLayout {
	if (before.length !== after.length) return layout;
	const placed: Record<string, SeatPoint> = {};
	const gaps: Record<string, number> = {};
	before.forEach((id, i) => {
		if (layout.placed[id]) placed[after[i]] = layout.placed[id];
		if (layout.gaps[id]) gaps[after[i]] = layout.gaps[id];
	});
	// Spots are by seat number, so they already stay where they were.
	return { ...layout, placed, gaps };
}

/**
 * The seating order read from where seats are drawn (Trevor, 2026-10-16): clockwise around
 * `centre`, so Distribute keeps a seat dragged to a new place there instead of putting it
 * back. Of the ways round the circle, the one that moves seats least onto `slots` (where seat
 * 1, 2, … will be drawn once spread) wins. Points are in pixels (y down), one per seat.
 */
export function orderAround(
	seating: readonly string[],
	points: readonly { x: number; y: number }[],
	centre: { x: number; y: number },
	slots: readonly { x: number; y: number }[] = points
): string[] {
	const n = seating.length;
	if (n === 0) return [];
	const angle = (p: { x: number; y: number }) => Math.atan2(p.y - centre.y, p.x - centre.x);
	const around = seating
		.map((id, i) => ({ id, i, a: angle(points[i]) }))
		.sort((p, q) => p.a - q.a || p.i - q.i);
	const cost = (start: number) =>
		around.reduce((sum, _, k) => {
			const p = points[around[(start + k) % n].i];
			return sum + (p.x - slots[k].x) ** 2 + (p.y - slots[k].y) ** 2;
		}, 0);
	let best = 0;
	for (let start = 1; start < n; start++) if (cost(start) < cost(best)) best = start;
	return around.map((_, k) => around[(best + k) % n].id);
}

/**
 * Everyone not on a spot back on the ring, evenly spaced in seating order: no gaps, nobody
 * placed by hand. The room map stays, spots and all.
 */
export function spreadEvenly(layout: SeatLayout): SeatLayout {
	return { ...layout, gaps: {}, placed: {} };
}

/** Whether Distribute has anything to do: a gap, or a seat placed by hand. */
export function canSpread(layout: SeatLayout): boolean {
	return [layout.gaps, layout.placed].some((part) => Object.keys(part).length > 0);
}

export function isDefaultLayout(layout: SeatLayout): boolean {
	return layout.shape === 'oval' && !canSpread(layout) && isEmptyMap(layout.map);
}

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * Reads a saved layout, keeping what is valid and dropping the rest, so a damaged or
 * hand-edited save never stops the board from drawing.
 */
export function parseSeatLayout(value: unknown): SeatLayout {
	if (typeof value !== 'object' || value === null) return DEFAULT_SEAT_LAYOUT;
	const raw = value as Record<string, unknown>;
	let layout: SeatLayout = {
		...DEFAULT_SEAT_LAYOUT,
		shape: raw.shape === 'circle' ? 'circle' : 'oval'
	};
	if (typeof raw.gaps === 'object' && raw.gaps !== null) {
		for (const [id, gap] of Object.entries(raw.gaps)) {
			if (isNumber(gap)) layout = withGap(layout, id, gap);
		}
	}
	if (typeof raw.placed === 'object' && raw.placed !== null) {
		for (const [id, point] of Object.entries(raw.placed)) {
			const p = point as Record<string, unknown> | null;
			if (p && isNumber(p.x) && isNumber(p.y)) layout = withPlaced(layout, id, { x: p.x, y: p.y });
		}
	}
	return { ...layout, map: parseRoomMap(raw.map) };
}
