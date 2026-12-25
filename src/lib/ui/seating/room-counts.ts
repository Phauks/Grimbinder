/**
 * A room at another number of players (Trevor, 2026-12-25: "show how different player counts may
 * affect where things should go", then "Allow for autogrow or different counts for number player
 * change"). A map says how many seats it was arranged for. For another number it grows to fit:
 * extra seats go in the widest gaps and spare ones leave where it is most crowded. Or each
 * number has its own arrangement (`each`), and one without follows the closest that has.
 *
 * `mapFor` gives the map to draw. It counts as arranged for that number, so whatever changes
 * it (the room's page, a game) keeps that number's arrangement with a plain edit.
 */
import type { Arrangement, Blocker, MapBoard, MapPoint, RoomMap, SeatSpot } from './room-map.ts';

/** A seat added between two others keeps at least this share of their distance from the middle. */
const OUTWARD = 0.82;
/** Fewer spots than this make no ring to grow. */
const RING_MIN = 3;
const MIDDLE: MapPoint = { x: 50, y: 50 };
/** How far from a blocker's edge an added seat keeps its middle, in map units. */
const CLEAR = 8;
const clamp = (n: number) => Math.round(Math.min(96, Math.max(4, n)) * 10) / 10;

/** Whether a seat at `at` would lie on `blocker`, on a board `wide` times as wide as tall. */
function onBlocker(blocker: Blocker, at: MapPoint, wide: number): boolean {
	const x = (at.x - blocker.at.x) * Math.max(1, wide);
	const y = (at.y - blocker.at.y) * Math.max(1, 1 / wide);
	const turn = (-blocker.turn * Math.PI) / 180;
	const along = Math.abs(x * Math.cos(turn) - y * Math.sin(turn));
	const across = Math.abs(x * Math.sin(turn) + y * Math.cos(turn));
	const [halfWidth, halfDepth] = [blocker.width / 2 + CLEAR, blocker.depth / 2 + CLEAR];
	return blocker.shape === 'round'
		? (along / halfWidth) ** 2 + (across / halfDepth) ** 2 < 1
		: along < halfWidth && across < halfDepth;
}

/** `at` moved straight out from the middle until it is off every blocker, if it can be. */
function offBlockers(at: MapPoint, blockers: readonly Blocker[], wide: number): MapPoint {
	for (let out = 1; out < 4; out += 0.04) {
		const x = MIDDLE.x + (at.x - MIDDLE.x) * out;
		const y = MIDDLE.y + (at.y - MIDDLE.y) * out;
		if (Math.min(x, y) < 4 || Math.max(x, y) > 96) break;
		if (!blockers.some((b) => onBlocker(b, { x, y }, wide))) return { x, y };
	}
	return at;
}

/** The number whose place on the ring is most crowded: the shortest way past it. */
function mostCrowded(spots: readonly SeatSpot[], apart: (a: MapPoint, b: MapPoint) => number) {
	const at = (i: number) => spots[(i + spots.length) % spots.length].at;
	const room = spots.map((s, i) => apart(at(i - 1), s.at) + apart(s.at, at(i + 1)));
	return room.lastIndexOf(Math.min(...room));
}

/** The spots with one more in the widest gap between two neighbours, no closer to the middle. */
function withOneMore(
	spots: readonly SeatSpot[],
	apart: (a: MapPoint, b: MapPoint) => number,
	clear: (at: MapPoint) => MapPoint
): SeatSpot[] {
	const next = (i: number) => spots[(i + 1) % spots.length];
	const gaps = spots.map((s, i) => apart(s.at, next(i).at));
	const widest = Math.max(...gaps);
	// The first of equal gaps, whatever the rounding.
	const i = gaps.findIndex((gap) => gap > widest - 0.01);
	const [a, b] = [spots[i], next(i)];
	const half = { x: (a.at.x + b.at.x) / 2, y: (a.at.y + b.at.y) / 2 };
	const reach = (OUTWARD * (apart(a.at, MIDDLE) + apart(b.at, MIDDLE))) / 2;
	const out = Math.max(1, reach / Math.max(apart(half, MIDDLE), 1));
	const at = clear({
		x: MIDDLE.x + (half.x - MIDDLE.x) * out,
		y: MIDDLE.y + (half.y - MIDDLE.y) * out
	});
	const spot: SeatSpot = {
		id: '',
		seat: 0,
		at: { x: clamp(at.x), y: clamp(at.y) },
		// Between two on the same couch, on it too.
		...(a.name && a.name === b.name ? { name: a.name } : {})
	};
	return [...spots.slice(0, i + 1), spot, ...spots.slice(i + 1)];
}

/**
 * The spots of `from` for `n` seats. Only a room with a spot for every seat it was arranged for
 * grows; in any other, seats with no spot go round the ring as they always do.
 */
function fitted(from: Arrangement, n: number, board: MapBoard): readonly SeatSpot[] {
	const sorted = from.spots.toSorted((a, b) => a.seat - b.seat);
	let full = 0;
	while (sorted[full]?.seat === full + 1) full++;
	// A spot past the seats it was arranged for is there for one more player.
	if (full < from.seats || full < RING_MIN || (n >= from.seats && n <= full)) return from.spots;
	const wide = board.width > 0 && board.height > 0 ? board.width / board.height : 1;
	const apart = (a: MapPoint, b: MapPoint) => Math.hypot((a.x - b.x) * wide, a.y - b.y);
	const clear = (at: MapPoint) => offBlockers(at, from.blockers, wide);
	let spots = sorted.slice(0, n < from.seats ? from.seats : full);
	while (spots.length > Math.max(1, n)) spots = spots.toSpliced(mostCrowded(spots, apart), 1);
	while (spots.length < n) spots = withOneMore(spots, apart, clear);
	return spots.map((s, i) => ({ ...s, id: `s${i + 1}`, seat: i + 1 }));
}

/** The map's own arrangement and, when each number has one, the others. */
function arrangements(map: RoomMap): Arrangement[] {
	if (map.seats === undefined || map.template) return [];
	const own = { seats: map.seats, spots: map.spots, blockers: map.blockers };
	return map.each ? [own, ...(map.others ?? [])] : [own];
}

/** The closest arrangement to `n` seats, the bigger of two as close. */
const closest = (all: readonly Arrangement[], n: number): Arrangement | undefined =>
	all.toSorted((a, b) => Math.abs(a.seats - n) - Math.abs(b.seats - n) || b.seats - a.seats)[0];

/** `map` for `n` seats on `board`; itself when it is already arranged for them. */
export function mapFor(map: RoomMap, n: number, board: MapBoard): RoomMap {
	const all = arrangements(map);
	const from = closest(all, n);
	if (!from || map.seats === n) return map;
	const kept = map.each ? all : (map.others ?? []);
	return {
		seats: n,
		...(map.each ? { each: true } : {}),
		...withOthers(kept.filter((a) => a.seats !== n)),
		spots: fitted(from, n, board),
		blockers: from.blockers
	};
}

const withOthers = (others: readonly Arrangement[]) => (others.length ? { others } : {});

/** The numbers of players with an arrangement of their own, when each may have one. */
export const arrangedFor = (map: RoomMap): number[] =>
	map.each ? arrangements(map).map((a) => a.seats) : [];

/**
 * Whether each number of players has its own arrangement, or one grows to fit them all: the one
 * drawn for `n` now. The others are kept in case it is turned on again.
 */
export function setEach(map: RoomMap, each: boolean, n: number): RoomMap {
	if (map.template) return { ...map, each };
	const from = closest(arrangements(map), n);
	const others = [...arrangements(map), ...(map.each ? [] : (map.others ?? []))].filter(
		(a, i, all) => a.seats !== from?.seats && all.findIndex((b) => b.seats === a.seats) === i
	);
	return {
		seats: from?.seats ?? n,
		...(each ? { each: true } : {}),
		...withOthers(others),
		spots: from?.spots ?? map.spots,
		blockers: from?.blockers ?? map.blockers
	};
}

/** Whether `n` players can go back to following the closest arrangement. */
export const canFollow = (map: RoomMap, n: number): boolean => {
	const own = arrangedFor(map);
	return own.length > 1 && own.includes(n);
};

/** `map` without the arrangement for `n` seats, which then follow the closest one. */
export function follow(map: RoomMap, n: number): RoomMap {
	if (!canFollow(map, n)) return map;
	const left = arrangements(map).filter((a) => a.seats !== n);
	const own = closest(left, n)!;
	return { each: true, ...withOthers(left.filter((a) => a !== own)), ...own };
}
