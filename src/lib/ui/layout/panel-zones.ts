import { SIDEBAR, type PanelId, type Spot } from './arrangement.ts';

/** A box on the screen, in px. */
export interface Rect {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** Where letting go of a dragged panel puts it. */
export interface Zone<V extends string> {
	spot: Spot<V>;
	rect: Rect;
}

/** How much of the board's width a new column's zone covers, and how far in half a panel's goes. */
const SIDE_SHARE = 0.4;
const HALF = 0.5;
/** The sidebar's middle puts a view back in it, so its halves are nearer its ends. */
const END = 0.3;

/**
 * The zones for dragging `panel`: a strip down the board's side for a column of its own, the
 * top and bottom of each panel it can share a column with, and the sidebar for going back in.
 */
export function zonesFor<V extends string>(
	spots: readonly Spot<V>[],
	panel: PanelId<V>,
	panels: ReadonlyMap<PanelId<V>, Rect>,
	board: Rect
): Zone<V>[] {
	const back = spots.some((spot) => spot.kind === 'inside');
	const shares = (of: PanelId<V>) =>
		spots.some((spot) => (spot.kind === 'over' || spot.kind === 'under') && spot.panel === of);
	return spots.flatMap((spot): Zone<V>[] => {
		if (spot.kind === 'side') {
			const width = SIDE_SHARE * board.width;
			const left = spot.side === 'left' ? board.left : board.left + board.width - width;
			return [{ spot, rect: { ...board, left, width } }];
		}
		const rect = panels.get(spot.kind === 'inside' ? SIDEBAR : spot.panel);
		if (!rect) return [];
		if (spot.kind === 'inside') {
			if (!shares(SIDEBAR)) return [{ spot, rect }];
			return [
				{
					spot,
					rect: { ...rect, top: rect.top + END * rect.height, height: (1 - 2 * END) * rect.height }
				}
			];
		}
		// A view still in the sidebar starts from its middle, which is no move.
		const middle = spot.panel === SIDEBAR && (back || !panels.has(panel));
		const height = (middle ? END : HALF) * rect.height;
		const top = spot.kind === 'over' ? rect.top : rect.top + rect.height - height;
		return [{ spot, rect: { ...rect, top, height } }];
	});
}
