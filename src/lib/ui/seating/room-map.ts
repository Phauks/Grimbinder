/**
 * A room map (plan M105): the room a game is played in, as two kinds of thing (Trevor,
 * 2026-12-18: "each is just a pre-set seat on a location, or a blocker like a table").
 *
 * - A seat spot is where one seat always sits: seat N, at a point on the board. Spots that
 *   share a name are one group ("Black couch"). A spot is drawn at the seat token's size, so
 *   nothing about it has a fixed size.
 * - A blocker is something nobody sits on (a table, a fireplace, a counter): a box, a round
 *   shape, or an outline drawn corner by corner, of any size and turned to any multiple of
 *   `ANGLE_STEP` degrees, so right angles and 30° and 45° are exact.
 *
 * Only where things are drawn: the seating order (who neighbours whom) is game data and never
 * changes here. Points are in % of the board; a blocker's size and corners are in units, a
 * hundredth of the board's shorter side, so it keeps its shape on any board. Pure TypeScript
 * with no game imports.
 */

/** A point as percentages of the board's width and height (0 to 100). */
export interface MapPoint {
	x: number;
	y: number;
}

/** The board's size in pixels, or any box of its shape. */
export interface MapBoard {
	width: number;
	height: number;
}

/** A point in units (hundredths of the board's shorter side), from a blocker's centre. */
export interface UnitPoint {
	x: number;
	y: number;
}

/** Where seat `seat` (1 for the first in the seating order) always sits. */
export interface SeatSpot {
	id: string;
	seat: number;
	at: MapPoint;
	/** The group it belongs to ("Black couch"), if any. */
	name?: string;
}

export const BLOCKER_SHAPES = ['box', 'round', 'drawn'] as const;
export type BlockerShape = (typeof BLOCKER_SHAPES)[number];

/** Something nobody sits on. */
export interface Blocker {
	id: string;
	shape: BlockerShape;
	/** Its centre, in % of the board. */
	at: MapPoint;
	/** A box's or round shape's size, in units, before it is turned. */
	width: number;
	depth: number;
	/** Degrees clockwise, a multiple of `ANGLE_STEP`. */
	turn: number;
	/** A drawn outline's corners, in units from `at`, before it is turned. */
	corners?: readonly UnitPoint[];
	name?: string;
}

/** The ready-made layouts a room can start from (room-templates.ts). */
export const ROOM_TEMPLATES = [
	'circle',
	'round',
	'long',
	'square',
	'living',
	'corner',
	'horseshoe'
] as const;
export type RoomTemplate = (typeof ROOM_TEMPLATES)[number];

/** Where everything goes for a number of seats. */
export interface Arrangement {
	seats: number;
	spots: readonly SeatSpot[];
	blockers: readonly Blocker[];
}

export interface RoomMap {
	/**
	 * The ready-made layout it still has, which places the spots and blockers for however many
	 * play (`laidOut` in room-templates.ts); there are none here then. Gone once anything moves.
	 */
	template?: RoomTemplate;
	/** How many seats it was arranged for; for another number it grows to fit (room-counts.ts). */
	seats?: number;
	/** Each number of players has its own arrangement: this one, and those in `others`. */
	each?: boolean;
	others?: readonly Arrangement[];
	spots: readonly SeatSpot[];
	blockers: readonly Blocker[];
}

export const EMPTY_ROOM_MAP: RoomMap = { spots: [], blockers: [] };

/** A room with the ready-made layout `template`. */
export const roomFrom = (template: RoomTemplate): RoomMap => ({
	template,
	spots: [],
	blockers: []
});

/** Turns and drawn edges snap to this many degrees: 15 gives 30°, 45°, 60° and right angles. */
export const ANGLE_STEP = 15;
/** The most seats a spot can name. */
export const MAX_SEAT = 20;
/** The smallest side of a blocker, in units. */
export const MIN_SIDE = 4;
const MAX_SIDE = 100;
const MAX_CORNERS = 24;
const MAX_NAME = 40;

/** One unit in pixels: a hundredth of the board's shorter side. */
export function mapUnit(board: MapBoard): number {
	return Math.max(0, Math.min(board.width, board.height)) / 100;
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Rounds to one decimal place, so saved maps stay small and stable. */
const tidy = (n: number) => Math.round(n * 10) / 10;
/** A whole number of `ANGLE_STEP`s, from 0 to 359. */
export const snapTurn = (degrees: number) =>
	(((Math.round(degrees / ANGLE_STEP) * ANGLE_STEP) % 360) + 360) % 360;

function inside(at: MapPoint): MapPoint {
	return { x: tidy(clamp(at.x, 0, 100)), y: tidy(clamp(at.y, 0, 100)) };
}

function nameOf(name: string): string {
	return name.trim().slice(0, MAX_NAME);
}

function withName<T extends { name?: string }>(thing: T, name: string): T {
	const out = { ...thing };
	delete out.name;
	const trimmed = nameOf(name);
	return trimmed ? { ...out, name: trimmed } : out;
}

function nextId(ids: readonly string[], prefix: string): string {
	let n = ids.length + 1;
	while (ids.includes(`${prefix}${n}`)) n++;
	return `${prefix}${n}`;
}

// ── Seat spots ─────────────────────────────────────────────────────────────────

/** The spot seat `seat` sits on, if the map has one. */
export function spotFor(map: RoomMap, seat: number): SeatSpot | undefined {
	return map.spots.find((s) => s.seat === seat);
}

/** The lowest seat number with no spot yet. */
export function freeSeat(map: RoomMap): number {
	let n = 1;
	while (spotFor(map, n)) n++;
	return n;
}

/**
 * Adds a spot at `at` for `seat` (by default the lowest seat with none); any spot that seat
 * had goes. The new spot is the last one.
 */
export function addSpot(map: RoomMap, at: MapPoint, seat = freeSeat(map)): RoomMap {
	const n = clamp(Math.round(seat), 1, MAX_SEAT);
	const id = nextId(
		map.spots.map((s) => s.id),
		's'
	);
	const spot: SeatSpot = { id, seat: n, at: inside(at) };
	return { ...map, spots: [...map.spots.filter((s) => s.seat !== n), spot] };
}

function changeSpot(map: RoomMap, id: string, edit: (spot: SeatSpot) => SeatSpot): RoomMap {
	return { ...map, spots: map.spots.map((s) => (s.id === id ? edit(s) : s)) };
}

export function moveSpot(map: RoomMap, id: string, at: MapPoint): RoomMap {
	return changeSpot(map, id, (s) => ({ ...s, at: inside(at) }));
}

/** Seat `seat` sits on spot `id` now; a spot it had before takes this spot's old seat. */
export function spotSeat(map: RoomMap, id: string, seat: number): RoomMap {
	const spot = map.spots.find((s) => s.id === id);
	if (!spot) return map;
	const n = clamp(Math.round(seat), 1, MAX_SEAT);
	return {
		...map,
		spots: map.spots.map((s) => {
			if (s.id === id) return { ...s, seat: n };
			if (s.seat === n) return { ...s, seat: spot.seat };
			return s;
		})
	};
}

export function nameSpot(map: RoomMap, id: string, name: string): RoomMap {
	return changeSpot(map, id, (s) => withName(s, name));
}

/** Groups of spots that share a name, each with the middle of its spots: for its label. */
export function spotGroups(map: RoomMap): { name: string; at: MapPoint; spots: SeatSpot[] }[] {
	const groups = new Map<string, SeatSpot[]>();
	for (const spot of map.spots) {
		if (!spot.name) continue;
		groups.set(spot.name, [...(groups.get(spot.name) ?? []), spot]);
	}
	return [...groups].map(([name, spots]) => ({
		name,
		spots,
		at: {
			x: spots.reduce((sum, s) => sum + s.at.x, 0) / spots.length,
			y: Math.min(...spots.map((s) => s.at.y))
		}
	}));
}

/**
 * Moves every spot named `name` (a couch) by the same amount, as far as the board has room for
 * all of them, so they keep their places beside each other.
 */
export function moveGroup(map: RoomMap, name: string, by: MapPoint): RoomMap {
	const group = map.spots.filter((s) => s.name === name);
	const within = (all: number[], step: number) =>
		clamp(
			step,
			Math.min(0, GROUP_EDGE - Math.min(...all)),
			Math.max(0, 100 - GROUP_EDGE - Math.max(...all))
		);
	const x = within(
		group.map((s) => s.at.x),
		by.x
	);
	const y = within(
		group.map((s) => s.at.y),
		by.y
	);
	const moved = (s: SeatSpot) => ({ ...s, at: inside({ x: s.at.x + x, y: s.at.y + y }) });
	return { ...map, spots: map.spots.map((s) => (s.name === name ? moved(s) : s)) };
}

/** How near the board's edge a group's seats can be moved, in % of the board. */
const GROUP_EDGE = 6;

// ── Blockers ───────────────────────────────────────────────────────────────────

/** A box or round shape's size when added, in units. */
const NEW_SIZE = { box: [30, 18], round: [20, 20] } as const;

/** Adds a box or round blocker at `at`; the new blocker is the last one. */
export function addBlocker(
	map: RoomMap,
	shape: Exclude<BlockerShape, 'drawn'>,
	at: MapPoint = { x: 50, y: 50 }
): RoomMap {
	const [width, depth] = NEW_SIZE[shape];
	const blocker: Blocker = {
		id: nextId(
			map.blockers.map((b) => b.id),
			'b'
		),
		shape,
		at: inside(at),
		width,
		depth,
		turn: 0
	};
	return { ...map, blockers: [...map.blockers, blocker] };
}

/**
 * Adds an outline drawn corner by corner, from corners in % of `board`: its centre is the
 * middle of its corners and it is not turned. Needs three corners.
 */
export function addDrawn(map: RoomMap, points: readonly MapPoint[], board: MapBoard): RoomMap {
	const unit = mapUnit(board);
	if (points.length < 3 || !(unit > 0)) return map;
	const px = points.slice(0, MAX_CORNERS).map((p) => ({
		x: (p.x / 100) * board.width,
		y: (p.y / 100) * board.height
	}));
	const xs = px.map((p) => p.x);
	const ys = px.map((p) => p.y);
	const centre = {
		x: (Math.min(...xs) + Math.max(...xs)) / 2,
		y: (Math.min(...ys) + Math.max(...ys)) / 2
	};
	const corners = px.map((p) => ({
		x: tidy((p.x - centre.x) / unit),
		y: tidy((p.y - centre.y) / unit)
	}));
	const blocker: Blocker = {
		id: nextId(
			map.blockers.map((b) => b.id),
			'b'
		),
		shape: 'drawn',
		at: inside({ x: (centre.x / board.width) * 100, y: (centre.y / board.height) * 100 }),
		...extent(corners),
		turn: 0,
		corners
	};
	return { ...map, blockers: [...map.blockers, blocker] };
}

/** The width and depth of the box round `corners`, in units. */
function extent(corners: readonly UnitPoint[]): { width: number; depth: number } {
	const xs = corners.map((c) => c.x);
	const ys = corners.map((c) => c.y);
	return {
		width: tidy(Math.max(...xs) - Math.min(...xs)),
		depth: tidy(Math.max(...ys) - Math.min(...ys))
	};
}

function changeBlocker(map: RoomMap, id: string, edit: (b: Blocker) => Blocker): RoomMap {
	return { ...map, blockers: map.blockers.map((b) => (b.id === id ? edit(b) : b)) };
}

export function moveBlocker(map: RoomMap, id: string, at: MapPoint): RoomMap {
	return changeBlocker(map, id, (b) => ({ ...b, at: inside(at) }));
}

/** Turns a blocker to `degrees`, snapped to `ANGLE_STEP`. */
export function turnBlocker(map: RoomMap, id: string, degrees: number): RoomMap {
	return changeBlocker(map, id, (b) => ({ ...b, turn: snapTurn(degrees) }));
}

export function nameBlocker(map: RoomMap, id: string, name: string): RoomMap {
	return changeBlocker(map, id, (b) => withName(b, name));
}

/**
 * Stretches a box or round blocker by dragging one corner (`cx`, `cy` each -1 or 1, which
 * corner) to `to`, in % of `board`: the opposite corner stays put.
 */
export function stretchBlocker(
	map: RoomMap,
	id: string,
	corner: { cx: -1 | 1; cy: -1 | 1 },
	to: MapPoint,
	board: MapBoard
): RoomMap {
	const blocker = map.blockers.find((b) => b.id === id);
	const unit = mapUnit(board);
	if (!blocker || blocker.shape === 'drawn' || !(unit > 0)) return map;
	const th = (blocker.turn * Math.PI) / 180;
	const cos = Math.cos(th);
	const sin = Math.sin(th);
	const centre = { x: (blocker.at.x / 100) * board.width, y: (blocker.at.y / 100) * board.height };
	// The fixed corner, in px.
	const fx = (-corner.cx * blocker.width * unit) / 2;
	const fy = (-corner.cy * blocker.depth * unit) / 2;
	const fixed = { x: centre.x + fx * cos - fy * sin, y: centre.y + fx * sin + fy * cos };
	const p = { x: (to.x / 100) * board.width, y: (to.y / 100) * board.height };
	// The drag, in the blocker's own frame.
	const dx = p.x - fixed.x;
	const dy = p.y - fixed.y;
	const lx = dx * cos + dy * sin;
	const ly = -dx * sin + dy * cos;
	const width = clamp(Math.abs(lx) / unit, MIN_SIDE, MAX_SIDE);
	const depth = clamp(Math.abs(ly) / unit, MIN_SIDE, MAX_SIDE);
	// The new centre: half way from the fixed corner, along the blocker's own axes.
	const hx = (corner.cx * width * unit) / 2;
	const hy = (corner.cy * depth * unit) / 2;
	const at = {
		x: ((fixed.x + hx * cos - hy * sin) / board.width) * 100,
		y: ((fixed.y + hx * sin + hy * cos) / board.height) * 100
	};
	return changeBlocker(map, id, (b) => ({
		...b,
		width: tidy(width),
		depth: tidy(depth),
		at: inside(at)
	}));
}

/**
 * Moves one corner of a drawn outline to `to` (in % of `board`), its edge from the corner
 * before snapped to `ANGLE_STEP`. The centre stays where it is.
 */
export function moveCorner(
	map: RoomMap,
	id: string,
	index: number,
	to: MapPoint,
	board: MapBoard
): RoomMap {
	const blocker = map.blockers.find((b) => b.id === id);
	const unit = mapUnit(board);
	const corners = blocker?.corners;
	if (!blocker || !corners || !corners[index] || !(unit > 0)) return map;
	const points = blockerCorners(blocker, board);
	const before = points[(index - 1 + points.length) % points.length];
	const snapped = snapFrom(before, to, board);
	// Back into the outline's own frame: units from the centre, unturned.
	const th = (-blocker.turn * Math.PI) / 180;
	const dx = ((snapped.x - blocker.at.x) / 100) * board.width;
	const dy = ((snapped.y - blocker.at.y) / 100) * board.height;
	const local = {
		x: tidy((dx * Math.cos(th) - dy * Math.sin(th)) / unit),
		y: tidy((dx * Math.sin(th) + dy * Math.cos(th)) / unit)
	};
	const next = corners.map((c, i) => (i === index ? local : c));
	return changeBlocker(map, id, (b) => ({ ...b, corners: next, ...extent(next) }));
}

/**
 * `to` (in % of `board`) moved so the line from `from` to it runs at a multiple of
 * `ANGLE_STEP` on screen, keeping its length: what drawing an outline snaps to.
 */
export function snapFrom(from: MapPoint, to: MapPoint, board: MapBoard): MapPoint {
	const dx = ((to.x - from.x) / 100) * board.width;
	const dy = ((to.y - from.y) / 100) * board.height;
	const length = Math.hypot(dx, dy);
	if (!(length > 0) || !(board.width > 0 && board.height > 0)) return to;
	const step = (ANGLE_STEP * Math.PI) / 180;
	const angle = Math.round(Math.atan2(dy, dx) / step) * step;
	return {
		x: from.x + ((length * Math.cos(angle)) / board.width) * 100,
		y: from.y + ((length * Math.sin(angle)) / board.height) * 100
	};
}

/**
 * An outline's corners with the last one slid along its own edge so the closing edge, back to
 * the first corner, also runs at a multiple of `ANGLE_STEP`: every edge of a drawn blocker is
 * exact, so four corners drawn roughly square make a true rectangle.
 */
export function closeOutline(points: readonly MapPoint[], board: MapBoard): MapPoint[] {
	const n = points.length;
	if (n < 3 || !(board.width > 0 && board.height > 0)) return [...points];
	const px = (p: MapPoint) => ({ x: (p.x / 100) * board.width, y: (p.y / 100) * board.height });
	const first = px(points[0]);
	const before = px(points[n - 2]);
	const last = px(points[n - 1]);
	// The last edge's direction, and the closing edge's, snapped.
	const d1 = { x: last.x - before.x, y: last.y - before.y };
	const step = (ANGLE_STEP * Math.PI) / 180;
	const close = Math.round(Math.atan2(first.y - last.y, first.x - last.x) / step) * step;
	const d2 = { x: Math.cos(close), y: Math.sin(close) };
	// before + t·d1 = first − s·d2, solved for t.
	const cross = d1.x * d2.y - d1.y * d2.x;
	if (Math.abs(cross) < 1e-9) return [...points];
	const t = ((first.x - before.x) * d2.y - (first.y - before.y) * d2.x) / cross;
	if (!(t > 0)) return [...points];
	const meet = { x: before.x + t * d1.x, y: before.y + t * d1.y };
	return [
		...points.slice(0, -1),
		{ x: (meet.x / board.width) * 100, y: (meet.y / board.height) * 100 }
	];
}

/** A drawn outline's corners, in % of `board`, turned. */
export function blockerCorners(blocker: Blocker, board: MapBoard): MapPoint[] {
	const unit = mapUnit(board);
	if (!blocker.corners || !(unit > 0)) return [];
	const th = (blocker.turn * Math.PI) / 180;
	return blocker.corners.map((c) => {
		const x = c.x * unit * Math.cos(th) - c.y * unit * Math.sin(th);
		const y = c.x * unit * Math.sin(th) + c.y * unit * Math.cos(th);
		return {
			x: blocker.at.x + (x / board.width) * 100,
			y: blocker.at.y + (y / board.height) * 100
		};
	});
}

// ── Both ───────────────────────────────────────────────────────────────────────

/** Takes a spot or a blocker away. */
export function removeFromMap(map: RoomMap, id: string): RoomMap {
	return {
		...map,
		spots: map.spots.filter((s) => s.id !== id),
		blockers: map.blockers.filter((b) => b.id !== id)
	};
}

export function isEmptyMap(map: RoomMap): boolean {
	return !map.template && !map.others && map.spots.length === 0 && map.blockers.length === 0;
}

// ── Reading a saved map ────────────────────────────────────────────────────────

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isShape = (s: unknown): s is BlockerShape => BLOCKER_SHAPES.includes(s as BlockerShape);

function readPoint(value: unknown): MapPoint | undefined {
	const p = value as Record<string, unknown> | null | undefined;
	return p && isNumber(p.x) && isNumber(p.y) ? { x: p.x, y: p.y } : undefined;
}

function readName(value: unknown): { name?: string } {
	const name = typeof value === 'string' ? nameOf(value) : '';
	return name ? { name } : {};
}

function parseSpot(value: unknown): SeatSpot | undefined {
	const raw = value as Record<string, unknown> | null;
	const at = readPoint(raw?.at);
	if (!raw || typeof raw.id !== 'string' || !raw.id || !at || !isNumber(raw.seat)) return undefined;
	const seat = Math.round(raw.seat);
	if (seat < 1 || seat > MAX_SEAT) return undefined;
	return { id: raw.id, seat, at: inside(at), ...readName(raw.name) };
}

function parseBlocker(value: unknown): Blocker | undefined {
	const raw = value as Record<string, unknown> | null;
	const at = readPoint(raw?.at);
	if (!raw || typeof raw.id !== 'string' || !raw.id || !at || !isShape(raw.shape)) return undefined;
	const base = {
		id: raw.id,
		at: inside(at),
		turn: snapTurn(isNumber(raw.turn) ? raw.turn : 0),
		...readName(raw.name)
	};
	if (raw.shape === 'drawn') {
		const corners = (Array.isArray(raw.corners) ? raw.corners : [])
			.map(readPoint)
			.filter((c): c is UnitPoint => c !== undefined)
			.slice(0, MAX_CORNERS)
			.map((c) => ({
				x: tidy(clamp(c.x, -MAX_SIDE, MAX_SIDE)),
				y: tidy(clamp(c.y, -MAX_SIDE, MAX_SIDE))
			}));
		if (corners.length < 3) return undefined;
		return { ...base, shape: 'drawn', corners, ...extent(corners) };
	}
	if (!isNumber(raw.width) || !isNumber(raw.depth)) return undefined;
	return {
		...base,
		shape: raw.shape,
		width: tidy(clamp(raw.width, MIN_SIDE, MAX_SIDE)),
		depth: tidy(clamp(raw.depth, MIN_SIDE, MAX_SIDE))
	};
}

/** Reads a saved map, keeping what is valid and dropping the rest. One spot a seat. */
export function parseRoomMap(value: unknown): RoomMap {
	const raw = value as Record<string, unknown> | null;
	const template = ROOM_TEMPLATES.find((id) => id === raw?.template);
	const each = raw?.each === true ? { each: true } : {};
	if (template) return { ...roomFrom(template), ...each };
	const own = parsePlaces(raw);
	const seats = readSeats(raw?.seats);
	const others: Arrangement[] = [];
	for (const item of Array.isArray(raw?.others) ? raw.others : []) {
		const at = readSeats((item as Record<string, unknown> | null)?.seats);
		if (at && at !== seats && !others.some((o) => o.seats === at))
			others.push({ seats: at, ...parsePlaces(item) });
	}
	if (!own.spots.length && !own.blockers.length && !others.length && !raw?.each)
		return EMPTY_ROOM_MAP;
	return { ...(seats ? { seats } : {}), ...each, ...(others.length ? { others } : {}), ...own };
}

const readSeats = (value: unknown): number | undefined =>
	isNumber(value) && value >= 1 ? Math.min(MAX_SEAT, Math.round(value)) : undefined;

function parsePlaces(value: unknown): Pick<RoomMap, 'spots' | 'blockers'> {
	const raw = value as { spots?: unknown; blockers?: unknown } | null;
	const spots: SeatSpot[] = [];
	const blockers: Blocker[] = [];
	const ids = new Set<string>();
	for (const item of Array.isArray(raw?.spots) ? raw.spots : []) {
		const spot = parseSpot(item);
		if (spot && !ids.has(spot.id) && !spots.some((s) => s.seat === spot.seat)) {
			ids.add(spot.id);
			spots.push(spot);
		}
	}
	for (const item of Array.isArray(raw?.blockers) ? raw.blockers : []) {
		const blocker = parseBlocker(item);
		if (blocker && !ids.has(blocker.id)) {
			ids.add(blocker.id);
			blockers.push(blocker);
		}
	}
	return { spots, blockers };
}
