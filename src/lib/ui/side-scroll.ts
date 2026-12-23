/**
 * The sums behind a row's sideways scroll bar (`primitives/SideScrollbar.svelte`): where its
 * thumb sits, as shares of the bar, and where the row goes for a drag, a click or a key.
 */
export interface SideScroll {
	/** How far the row has scrolled, how much of it shows, and all of it, in px. */
	at: number;
	room: number;
	all: number;
}

/** The thumb is never shorter than this share of the bar, so it can always be grabbed. */
const SHORTEST = 0.12;

/** How far the row can scroll, in px: 0 when all of it shows. */
export function furthest({ room, all }: SideScroll): number {
	// A zoomed page can be a fraction of a pixel over: that is not something to scroll.
	return all - room > 1 ? all - room : 0;
}

/** The thumb's start and width, each a share (0 to 1) of the bar. */
export function thumb(row: SideScroll): { start: number; width: number } {
	const end = furthest(row);
	if (end === 0) return { start: 0, width: 1 };
	const width = Math.max(SHORTEST, row.room / row.all);
	const done = Math.min(1, Math.max(0, row.at / end));
	return { start: done * (1 - width), width };
}

/** Where the row goes when the thumb is dragged `moved` (a share of the bar) from `row.at`. */
export function dragged(row: SideScroll, moved: number): number {
	const { width } = thumb(row);
	return width >= 1 ? 0 : clamp(row, row.at + (moved / (1 - width)) * furthest(row));
}

/** Most of a screenful, so the last token seen is still there after a click beside the thumb. */
const page = (row: SideScroll) => row.room * 0.8;

/** Where a click at `share` of the bar takes the row: a screenful towards it; on the thumb, nowhere. */
export function pressed(row: SideScroll, share: number): number {
	const { start, width } = thumb(row);
	if (share < start) return clamp(row, row.at - page(row));
	if (share > start + width) return clamp(row, row.at + page(row));
	return row.at;
}

/** Where a key takes the row; undefined for a key that isn't the bar's. */
export function keyed(row: SideScroll, key: string): number | undefined {
	const step = row.room * 0.2;
	const to: Record<string, number> = {
		ArrowLeft: row.at - step,
		ArrowRight: row.at + step,
		PageUp: row.at - page(row),
		PageDown: row.at + page(row),
		Home: 0,
		End: furthest(row)
	};
	return key in to ? clamp(row, to[key]) : undefined;
}

const clamp = (row: SideScroll, at: number) => Math.min(furthest(row), Math.max(0, at));
