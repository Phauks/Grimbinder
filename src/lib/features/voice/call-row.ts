/**
 * The rows the faces under the board take (CallPanel's `row`; Trevor, 2026-12-31, picked "Under
 * the board only"): one while every face has room at its smallest, then two. A narrow screen
 * keeps to one, swiped sideways, so the board keeps its height.
 */
export interface CallRow {
	rows: 1 | 2;
	/** Faces in each row. */
	across: number;
}

export function callRow(
	/** Every face, this device's own included. */
	faces: number,
	/** The room across, and what the smallest face takes of it with its gap, in the same unit. */
	width: number,
	least: number,
	swiped: boolean
): CallRow {
	if (swiped || faces * least <= width) return { rows: 1, across: faces };
	return { rows: 2, across: Math.ceil(faces / 2) };
}
