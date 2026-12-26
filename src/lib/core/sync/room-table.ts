/**
 * The open table in a room (core/open-table, plan M204): what its devices and the room say to each
 * other. The table stands in the Room (room-lobby.ts), whose people come and go as they like, so
 * nobody has a seat to be given and someone who joins late plays too. Its pieces are kept apart
 * from the room, and a change sends only what changed, never the whole room's view.
 */
import type { TableLine } from '../open-table/acts.ts';
import type { ShownPiece } from '../open-table/pieces.ts';

/** From a device at the table, every field unchecked. */
export type TableMessage =
	/** Asks for the whole table: when it comes to it, and when it missed a change. */
	| { type: 'table-get' }
	/** One act (core/open-table/acts.ts). */
	| { type: 'table-act'; act: unknown }
	/** Where a piece is while someone still holds it: passed on, never kept. */
	| { type: 'table-hold'; id: unknown; x: unknown; y: unknown };

export type TableServerMessage =
	| { type: 'table-all'; table: string; seq: number; pieces: ShownPiece[]; log: TableLine[] }
	/** One change by member `by`; `undone` is the line it took back. */
	| {
			type: 'table-change';
			seq: number;
			by: string;
			set: ShownPiece[];
			gone: string[];
			line?: TableLine;
			undone?: string;
	  }
	| { type: 'table-hold'; by: string; id: string; x: number; y: number };

/** The table's own id, which the device that runs the room makes; none when it isn't one. */
export const readTableId = (raw: unknown): string | undefined =>
	typeof raw === 'string' && /^[\w-]{8,40}$/.test(raw) ? raw : undefined;
