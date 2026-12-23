/**
 * Room for the script's name in the lower left corner of a player's grim (Trevor, 2026-10-18: it ran
 * into Seat 4's name on a phone; and it stays in that corner whatever the token size). The
 * name keeps its height; this finds how wide it may be before it reaches a seat or a name.
 */
import type { Box } from './name-placement.ts';

/** How wide the name may be, in px; 0 when the corner has no room. */
export function cornerRoom(
	boxes: readonly Box[],
	board: { width: number; height: number },
	/** The name's height, its offset from the edges included. */
	height: number,
	gap: number
): number {
	const top = board.height - height;
	const low = boxes.filter((b) => b.y + b.h / 2 > top);
	return Math.max(0, Math.min(board.width, ...low.map((b) => b.x - b.w / 2)) - gap);
}

/** The corner's lines that show only where there is room; `rule` is each rule after the first. */
export type OptionalLine = 'game' | 'clock' | 'rule';

/** How tall the corner is without its optional lines, and what each of those adds, in px. */
export interface CornerHeights extends Record<OptionalLine, number> {
	base: number;
}

/** To the browser's own layout step, so adding lines up never drifts by a hair. */
const snap = (px: number) => Math.round(px * 64) / 64;

/**
 * The corner's heights from what is drawn at one moment. The base comes out the same whichever
 * optional lines are drawn, so choosing the lines never changes what the choice is made from.
 * A line not drawn now keeps its last height (`before`).
 */
export function cornerHeights(
	total: number,
	drawn: readonly { line: OptionalLine; height: number }[],
	before: CornerHeights
): CornerHeights {
	const heights = { ...before, base: snap(total - drawn.reduce((sum, d) => sum + d.height, 0)) };
	for (const { line, height } of drawn) if (height > 0) heights[line] = snap(height);
	return heights;
}

/** What the corner has to show. */
export interface CornerContent {
	/** How many lines the mode and special rules take, one each. */
	rules: number;
	game: boolean;
	/** The game's name can start the line under it instead. */
	gameCanShare: boolean;
	clock: boolean;
	/** Game time can follow the join code instead. */
	clockCanShare: boolean;
}

/**
 * Which optional lines the corner has room for, and how wide it may then be. A line per special
 * rule (Trevor, 2026-10-19) when they all fit, else one line; then the game's name and Game time
 * each take a line of their own where at least `least` px are left beside the seats, else share
 * one, so the script's name and the rules keep their room.
 */
export function fitCornerLines(
	heights: CornerHeights,
	content: CornerContent,
	/** How wide the corner may be for a given height (`cornerRoom`). */
	fitRoom: (height: number) => number,
	least: number
): { room: number; stack: boolean; game: boolean; clock: boolean } {
	const stacked = heights.base + (content.rules - 1) * heights.rule;
	const stack = content.rules > 1 && fitRoom(stacked) >= least;
	let height = stack ? stacked : heights.base;
	const game = content.game && (!content.gameCanShare || fitRoom(height + heights.game) >= least);
	if (game) height += heights.game;
	const clock =
		content.clock && (!content.clockCanShare || fitRoom(height + heights.clock) >= least);
	if (clock) height += heights.clock;
	return { room: fitRoom(height), stack, game, clock };
}
