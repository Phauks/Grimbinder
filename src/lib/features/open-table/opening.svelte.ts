/** A kept table on its way to the open table, which takes it once the room is ready for it. */
import type { SavedTable } from '#lib/core/open-table/table-file.ts';

export interface Opening {
	table: SavedTable;
	/** Pieces of the file it came from that the open table has no place for. */
	leftOut?: number;
	/** Cards of it that are more than a table holds. */
	lostCards?: number;
}

let waiting = $state.raw<Opening>();

export const opening = {
	get waiting(): Opening | undefined {
		return waiting;
	},
	send(next: Opening): void {
		waiting = next;
	},
	take(): Opening | undefined {
		const next = waiting;
		waiting = undefined;
		return next;
	}
};
