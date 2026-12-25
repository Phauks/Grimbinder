/** The room faces have on the page under its top line, in hundredths of its width, less the gaps. */
const AREA = { width: 95, height: 47 };
/** A camera's own shape, which each tile keeps close to. */
const CAMERA = 4 / 3;

/**
 * The faces' grid with `room` places kept side by side for what is happening now, and the column
 * that starts at: after the last face, or on a row of its own where too few are left there.
 */
export function withNow(faces: number, room: number) {
	const grid = rowsFor(faces + room);
	const next = faces % grid.columns;
	return { ...grid, now: grid.columns - next < Math.min(room, grid.columns) ? 1 : next + 1 };
}

/** The grid that draws `count` tiles largest; of two as large, the one with fewer rows. */
export function rowsFor(count: number): { columns: number; rows: number } {
	let best = { columns: 1, rows: Math.max(count, 1), width: 0 };
	for (let columns = 1; columns <= count; columns++) {
		const rows = Math.ceil(count / columns);
		const width = Math.min(AREA.width / columns, (AREA.height / rows) * CAMERA);
		if (width >= best.width) best = { columns, rows, width };
	}
	return { columns: best.columns, rows: best.rows };
}
