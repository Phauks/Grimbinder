/** The space between two tiles, as a share of a tile. */
export const TILE_GAP = 0.13;

/**
 * How many tiles go in a row and how wide each is, so a bag of `count` tiles fills `width` by
 * `height` with all of them on screen (Trevor, 2026-12-31: chips large enough to fill the
 * screen). Full rows win over slightly bigger tiles (8 is 4 and 4, not 3, 3 and 2). When they
 * would come out smaller than `least`, they take three a row and the page scrolls.
 */
export function fitTiles(
	count: number,
	{ width, height, least, most }: { width: number; height: number; least: number; most: number }
): { columns: number; size: number } {
	const wide = (columns: number) => width / (columns + (columns - 1) * TILE_GAP);
	let best = { columns: 1, size: 0 };
	let bestScore = 0;
	for (let columns = 1; columns <= count; columns++) {
		const rows = Math.ceil(count / columns);
		const size = Math.min(wide(columns), height / (rows + (rows - 1) * TILE_GAP), most);
		const last = count - columns * (rows - 1);
		const score = size * (0.8 + (0.2 * last) / columns);
		if (score > bestScore) {
			bestScore = score;
			best = { columns, size };
		}
	}
	if (best.size >= least) return best;
	const columns = Math.min(3, Math.max(count, 1));
	return { columns, size: Math.min(wide(columns), most) };
}
