/**
 * A handwriting scratch pad, kept as vector strokes so it redraws sharply at any size.
 *
 * Coordinates are in pad units: 1 is the width of the pad the drawing started on, so a drawing
 * made on a phone keeps its shape on a tablet or after rotating. The pad fills whatever space
 * it has; `fitScale` shrinks a drawing that came from a taller or wider pad until it all shows. Colours are names the UI resolves
 * through the theme, so ink stays readable in light and dark themes.
 */

/** Saved pads of any other version are not read (`readPad`). */
const SCRATCH_SCHEMA_VERSION = 3;

/** How far a point can sit from the pad's corner, in pad units (a guard on saved data). */
const MAX_EXTENT = 8;

export const SCRATCH_COLOURS = ['ink', 'good', 'evil', 'highlight'] as const;
export type ScratchColour = (typeof SCRATCH_COLOURS)[number];

/**
 * One ink per player, for a drawing the table makes together (A Fake Artist Goes to New York,
 * Trevor 2026-12-18): a player's lines keep their colour, so the table sees who drew what.
 * Seats past the last share an ink with an earlier one.
 */
export const PLAYER_INKS = [
	'player1',
	'player2',
	'player3',
	'player4',
	'player5',
	'player6',
	'player7',
	'player8',
	'player9',
	'player10'
] as const;
export type PlayerInk = (typeof PLAYER_INKS)[number];
export type ScratchInk = ScratchColour | PlayerInk;

/** The ink of the player in this seat (from 0). */
export const playerInk = (seat: number): PlayerInk => PLAYER_INKS[seat % PLAYER_INKS.length];

export type ScratchTool = 'pen' | 'eraser';

/** Paper colours; the UI maps each to a page colour and inks that read on it. */
export const SCRATCH_PAPERS = ['leather', 'parchment', 'white'] as const;
export type ScratchPaper = (typeof SCRATCH_PAPERS)[number];

/**
 * Sizes are steps on a slider (1 to SIZE_STEPS); each step widens the pen or eraser by a fixed
 * fraction of the pad's width. The pen's size is its width at the middle pressure (0.5).
 */
export const SIZE_STEPS = 20;
const SIZE_UNIT: Record<ScratchTool, number> = { pen: 0.002, eraser: 0.0075 };
const DEFAULT_SIZE: Record<ScratchTool, number> = { pen: 4, eraser: 7 };

/** A whole slider step from 1 to SIZE_STEPS. */
function clampStep(step: number): number {
	return Math.min(SIZE_STEPS, Math.max(1, Math.round(step)));
}

/** Base width for a tool at a slider step, as a fraction of the pad's width. */
export function sizeWidth(tool: ScratchTool, step: number): number {
	return round(clampStep(step) * SIZE_UNIT[tool]);
}

/** Remembered slider steps; anything missing or invalid falls back to the default. */
export function parseSizes(raw: unknown): Record<ScratchTool, number> {
	const sizes = { ...DEFAULT_SIZE };
	if (typeof raw !== 'object' || raw === null) return sizes;
	for (const tool of ['pen', 'eraser'] as const) {
		const step = (raw as Record<string, unknown>)[tool];
		if (typeof step === 'number' && Number.isFinite(step)) sizes[tool] = clampStep(step);
	}
	return sizes;
}

/** Points closer than this to the last one (a fraction of the width) are dropped. */
const MIN_POINT_DISTANCE = 0.0015;

export interface ScratchStroke {
	tool: ScratchTool;
	colour: ScratchInk;
	/** Base width, a fraction of the pad's width (see `sizeWidth`). */
	size: number;
	/** Flat x, y, pressure triples; pressure is 0-1 (0.5 when the input has none). */
	points: number[];
}

export interface ScratchPad {
	schemaVersion: typeof SCRATCH_SCHEMA_VERSION;
	strokes: ScratchStroke[];
	/** Empty until the player names it. */
	title: string;
	paper: ScratchPaper;
	/** Locked pads can be looked at but not drawn on. */
	locked: boolean;
	/** Hidden pads show no drawing in the list of pads. */
	hidden: boolean;
	/** Orders the list of pads, oldest first. */
	createdAt: number;
}

export function emptyPad(createdAt = 0): ScratchPad {
	return {
		schemaVersion: SCRATCH_SCHEMA_VERSION,
		strokes: [],
		title: '',
		paper: 'leather',
		locked: false,
		hidden: false,
		createdAt
	};
}

/** Width of a stroke at one point, as a fraction of the pad's width. */
export function strokeWidth(stroke: Pick<ScratchStroke, 'tool' | 'size'>, pressure: number) {
	if (stroke.tool === 'eraser') return stroke.size;
	// Half pressure draws the base width; a light touch thins it, a firm one thickens it.
	const p = Math.min(1, Math.max(0, pressure));
	return stroke.size * (0.4 + 1.2 * p);
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Appends a point unless it is too close to the previous one (keeps saved pads small and
 * strokes smooth). Returns true when the point was added.
 */
export function addPoint(points: number[], x: number, y: number, pressure: number): boolean {
	const n = points.length;
	if (n >= 3) {
		const dx = x - points[n - 3];
		const dy = y - points[n - 2];
		if (dx * dx + dy * dy < MIN_POINT_DISTANCE * MIN_POINT_DISTANCE) return false;
	}
	points.push(
		round(Math.min(MAX_EXTENT, Math.max(0, x))),
		round(Math.min(MAX_EXTENT, Math.max(0, y))),
		round(Math.min(1, Math.max(0, pressure)))
	);
	return true;
}

/**
 * Pixels per pad unit for a pad `width` x `height` pixels: the full width, unless the
 * drawing reaches further right or lower than that shows, then small enough to show it all.
 */
export function fitScale(strokes: readonly ScratchStroke[], width: number, height: number) {
	let right = 1;
	let bottom = 0;
	for (const stroke of strokes) {
		if (stroke.tool !== 'pen') continue;
		const edge = stroke.size;
		for (let i = 0; i < stroke.points.length; i += 3) {
			right = Math.max(right, stroke.points[i] + edge);
			bottom = Math.max(bottom, stroke.points[i + 1] + edge);
		}
	}
	return Math.min(width / right, bottom > 0 ? height / bottom : Infinity);
}

/** The area the ink covers, in pad units, or undefined for a blank pad. */
export interface InkBounds {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export function inkBounds(strokes: readonly ScratchStroke[]): InkBounds | undefined {
	let bounds: InkBounds | undefined;
	for (const stroke of strokes) {
		if (stroke.tool !== 'pen') continue;
		const edge = stroke.size;
		for (let i = 0; i < stroke.points.length; i += 3) {
			const [x, y] = [stroke.points[i], stroke.points[i + 1]];
			bounds = {
				left: Math.min(bounds?.left ?? Infinity, x - edge),
				top: Math.min(bounds?.top ?? Infinity, y - edge),
				right: Math.max(bounds?.right ?? -Infinity, x + edge),
				bottom: Math.max(bounds?.bottom ?? -Infinity, y + edge)
			};
		}
	}
	return bounds;
}

/**
 * Where to draw a pad in a preview `width` x `height` pixels: the ink as large as fits,
 * centred, so a preview of any shape shows the drawing and no empty paper beside it. Never
 * larger than the pad's own full-width size, so a small mark stays small.
 */
export function previewFit(strokes: readonly ScratchStroke[], width: number, height: number) {
	const bounds = inkBounds(strokes);
	if (!bounds) return { scale: width, x: 0, y: 0 };
	const w = bounds.right - bounds.left;
	const h = bounds.bottom - bounds.top;
	const scale = Math.min(width, width / w, height / h);
	return {
		scale,
		x: (width - w * scale) / 2 - bounds.left * scale,
		y: (height - h * scale) / 2 - bounds.top * scale
	};
}

/** The strokes on the pad plus the ones undone, which Redo brings back. */
export interface ScratchHistory {
	strokes: readonly ScratchStroke[];
	undone: readonly ScratchStroke[];
}

export function commitStroke(history: ScratchHistory, stroke: ScratchStroke): ScratchHistory {
	if (!stroke.points.length) return history;
	return { strokes: [...history.strokes, stroke], undone: [] };
}

export function undo(history: ScratchHistory): ScratchHistory {
	const last = history.strokes.at(-1);
	if (!last) return history;
	return { strokes: history.strokes.slice(0, -1), undone: [...history.undone, last] };
}

export function redo(history: ScratchHistory): ScratchHistory {
	const next = history.undone.at(-1);
	if (!next) return history;
	return { strokes: [...history.strokes, next], undone: history.undone.slice(0, -1) };
}

function isStroke(value: unknown): value is ScratchStroke {
	if (!value || typeof value !== 'object') return false;
	const s = value as Record<string, unknown>;
	return (
		(s.tool === 'pen' || s.tool === 'eraser') &&
		(SCRATCH_COLOURS as readonly unknown[]).includes(s.colour) &&
		typeof s.size === 'number' &&
		Number.isFinite(s.size) &&
		s.size > 0 &&
		Array.isArray(s.points) &&
		s.points.length % 3 === 0 &&
		s.points.every((n) => typeof n === 'number' && Number.isFinite(n))
	);
}

/**
 * Reads a saved pad of the current version; any other version is undefined (no migrations,
 * Trevor 2026-11-10). Unreadable strokes are dropped rather than failing.
 */
export function readPad(raw: unknown): ScratchPad | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const record = raw as Record<string, unknown>;
	if (!Array.isArray(record.strokes) || record.schemaVersion !== SCRATCH_SCHEMA_VERSION) {
		return undefined;
	}
	const strokes: unknown[] = record.strokes;
	const fallback = emptyPad();
	const paper = (SCRATCH_PAPERS as readonly unknown[]).includes(record.paper)
		? (record.paper as ScratchPaper)
		: fallback.paper;
	const createdAt =
		typeof record.createdAt === 'number' && Number.isFinite(record.createdAt)
			? record.createdAt
			: undefined;
	return {
		schemaVersion: SCRATCH_SCHEMA_VERSION,
		strokes: strokes.filter(isStroke).map((s) => ({ ...s, points: [...s.points] })),
		title: typeof record.title === 'string' ? record.title : fallback.title,
		paper,
		locked: record.locked === true,
		hidden: record.hidden === true,
		createdAt: createdAt ?? fallback.createdAt
	};
}
