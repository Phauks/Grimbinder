/**
 * The ready-made room layouts (Trevor, 2026-12-25: "create some templates for rooms to make it
 * easier to understand and use (identify common layouts for example"): how people really sit to
 * play, made of seat spots and blockers like any room. Each is laid out for 5 to 20 seats and
 * for the board's shape, so a room that still has its layout (`RoomMap.template`) fits however
 * many play in it. `laidOut` gives the spots and blockers to draw; it carries no template, so
 * the first change made to them keeps the room as it then is.
 *
 * Drawn in units, a hundredth of the board's shorter side, from the middle of the room, on a
 * board wider than it is tall; a tall board has it turned on its side.
 */
import { mapFor } from './room-counts.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import {
	type Blocker,
	type MapBoard,
	type RoomMap,
	type RoomTemplate,
	type SeatSpot
} from './room-map.ts';

/** The fewest seats a layout is drawn for; with fewer playing, its last places are empty. */
const FEWEST = 5;
/** The board a room is drawn on when there is no board yet: a card's picture. */
export const PICTURE_BOARD: MapBoard = { width: 160, height: 100 };
/** A board narrower than this (width / height) has the layout on its side. */
const TALL = 0.9;
/** What a seat needs past its middle, in units: a layout is drawn this far from the sides. */
const SIDE = 9;

interface Place {
	x: number;
	y: number;
	/** Places with the same name are one couch. */
	name?: string;
}
interface Piece {
	shape: 'box' | 'round';
	x: number;
	y: number;
	w: number;
	d: number;
	name?: string;
}

/** `n` points evenly along a line, `gap` apart, centred on (cx, cy). */
const row = (
	n: number,
	gap: number,
	cx: number,
	cy: number,
	dx: number,
	dy: number,
	name?: string
): Place[] =>
	Array.from({ length: n }, (_, i) => {
		const o = (i - (n - 1) / 2) * gap;
		return { x: cx + dx * o, y: cy + dy * o, ...(name ? { name } : {}) };
	});

/**
 * Points an equal distance apart round an ellipse, clockwise from the bottom, with room for
 * `open` more left empty there: the Storyteller's way into the circle.
 */
function ring(n: number, rx: number, ry: number, open = 0): Place[] {
	const steps = 720;
	const pts = Array.from({ length: steps + 1 }, (_, i) => {
		const a = (i / steps) * 2 * Math.PI + Math.PI;
		return { x: rx * Math.sin(a), y: -ry * Math.cos(a) };
	});
	const len = [0];
	for (let i = 1; i <= steps; i++)
		len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
	const total = len[steps];
	return Array.from({ length: n }, (_, k) => {
		const want = open ? ((k + (open + 1) / 2) / (n + open)) * total : ((k + 0.5) / n) * total;
		const i = len.findIndex((l) => l >= want);
		return pts[i];
	});
}

/** Each layout's places, in seating order clockwise, and what stands in the room. */
function plan(id: RoomTemplate, n: number): { places: Place[]; pieces: Piece[] } {
	const wide = Math.min(64, 38 + Math.max(0, n - 9) * 3);
	switch (id) {
		case 'circle':
			return { places: ring(n, wide, 38, 1), pieces: [] };
		case 'round':
			return {
				places: ring(n, wide, 38),
				pieces: [
					{ shape: 'round', x: 0, y: 0, w: (wide - 11) * 2, d: 54, name: t('room.layout.table') }
				]
			};
		case 'long': {
			const sides = n - 2;
			const top = Math.ceil(sides / 2);
			const gap = Math.min(20, 124 / top);
			const half = (gap * top) / 2;
			return {
				places: [
					...row(top, gap, 0, -25, 1, 0),
					{ x: half + 11, y: 0 },
					...row(sides - top, gap, 0, 25, -1, 0),
					{ x: -half - 11, y: 0 }
				],
				pieces: [{ shape: 'box', x: 0, y: 0, w: half * 2, d: 28, name: t('room.layout.table') }]
			};
		}
		case 'square': {
			const end = n < 8 ? 1 : n < 14 ? 2 : 3;
			const sides = n - end * 2;
			const top = Math.ceil(sides / 2);
			const gap = Math.min(20, 118 / top);
			const half = Math.max(24, (gap * top) / 2);
			return {
				places: [
					...row(top, gap, 0, -37, 1, 0),
					...row(end, 17, half + 11, 0, 0, 1),
					...row(sides - top, gap, 0, 37, -1, 0),
					...row(end, 17, -half - 11, 0, 0, -1)
				],
				pieces: [
					{ shape: 'box', x: -half / 2, y: 0, w: half, d: 52, name: t('room.layout.table') },
					{ shape: 'box', x: half / 2, y: 0, w: half, d: 52, name: t('room.layout.table') }
				]
			};
		}
		case 'living': {
			const couch = n < 7 ? 2 : n < 12 ? 3 : n < 18 ? 4 : 5;
			const rest = n - couch * 2;
			const right = Math.ceil(rest / 2);
			const x = 30 + couch * 6;
			return {
				places: [
					...row(couch, 14, 0, -37, 1, 0, t('room.layout.couch')),
					...row(right, Math.min(18, 76 / right), x, 0, 0, 1),
					...row(couch, 14, 0, 37, -1, 0, t('room.layout.sofa')),
					...row(rest - right, Math.min(18, 76 / right), -x, 0, 0, -1)
				],
				pieces: [
					{ shape: 'box', x: 0, y: 0, w: 24 + couch * 5, d: 24, name: t('room.layout.coffeeTable') }
				]
			};
		}
		case 'corner': {
			// An L-shaped couch along the top and right, chairs along the other two sides.
			const top = n < 7 ? 2 : n < 12 ? 3 : n < 17 ? 4 : 5;
			const down = n < 9 ? 1 : n < 14 ? 2 : 3;
			const rest = n - top - down;
			const low = rest - Math.min(4, Math.floor(rest / 2));
			const x = 20 + top * 7;
			const down0 = -37 + 14.5;
			return {
				places: [
					...Array.from({ length: top }, (_, i) => ({
						x: x - (top - 1 - i) * 14.5,
						y: -37,
						name: t('room.layout.couch')
					})),
					...Array.from({ length: down }, (_, i) => ({
						x,
						y: down0 + i * 14.5,
						name: t('room.layout.couch')
					})),
					...row(low, Math.min(20, (2 * x - 14) / Math.max(1, low - 1)), -6, 37, -1, 0),
					...row(rest - low, Math.min(20, 58 / Math.max(1, rest - low - 1)), -x, -4, 0, -1)
				],
				pieces: [
					{ shape: 'box', x: 0, y: 0, w: 20 + top * 6, d: 26, name: t('room.layout.coffeeTable') }
				]
			};
		}
		case 'horseshoe': {
			const side = Math.max(1, Math.round(n * 0.25));
			const top = n - side * 2;
			const gap = Math.min(20, 130 / top);
			const half = Math.max(26, (gap * top) / 2 + 2);
			const sideGap = Math.min(18, 66 / side);
			return {
				places: [
					...row(side, sideGap, -half - 11, 8, 0, -1),
					...row(top, gap, 0, -40, 1, 0),
					...row(side, sideGap, half + 11, 8, 0, 1)
				],
				pieces: [
					{ shape: 'box', x: 0, y: -22, w: half * 2, d: 14, name: t('room.layout.table') },
					{ shape: 'box', x: -half + 7, y: 14, w: 14, d: 58 },
					{ shape: 'box', x: half - 7, y: 14, w: 14, d: 58 }
				]
			};
		}
	}
}

/** The spots and blockers of `template` for `seats` seats on `board`. */
function lay(template: RoomTemplate, seats: number, board: MapBoard): RoomMap {
	const aspect = board.width > 0 && board.height > 0 ? board.width / board.height : 1.6;
	const tall = aspect < TALL;
	const long = Math.max(1, tall ? 1 / aspect : aspect) * 100;
	const { places, pieces } = plan(template, Math.max(FEWEST, seats));
	// A squarer board than the layout needs draws it closer together lengthways.
	const reach = Math.max(...places.map((p) => Math.abs(p.x))) + SIDE;
	const squeeze = Math.min(1, long / 2 / reach);
	const at = (x: number, y: number) => {
		const along = 50 + ((x * squeeze) / long) * 100;
		return tall ? { x: 50 - y, y: along } : { x: along, y: 50 + y };
	};
	const spots = places.map((p, i): SeatSpot => ({
		id: `s${i + 1}`,
		seat: i + 1,
		at: at(p.x, p.y),
		...(p.name ? { name: p.name } : {})
	}));
	const blockers = pieces.map((b, i): Blocker => {
		const w = b.w * squeeze;
		return {
			id: `b${i + 1}`,
			shape: b.shape,
			at: at(b.x, b.y),
			width: tall ? b.d : w,
			depth: tall ? w : b.d,
			turn: 0,
			...(b.name ? { name: b.name } : {})
		};
	});
	return { seats, spots, blockers };
}

/**
 * `map` as it is drawn for `seats` seats on `board`: a room that still has its ready-made
 * layout is laid out for them, and any other is as it was arranged for them, or grown to fit
 * (room-counts.ts).
 */
export function laidOut(map: RoomMap, seats: number, board: MapBoard): RoomMap {
	if (!map.template) return mapFor(map, seats, board);
	const laid = lay(map.template, seats, board);
	return map.each ? { ...laid, each: true } : laid;
}

/** A ready-made layout's name, also its new room's. */
export const templateName = (template: RoomTemplate): string => t(`room.layout.${template}`);
