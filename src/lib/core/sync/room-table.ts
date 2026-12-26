/**
 * The open table in a room (core/open-table, plan M204): what its devices and the room say to each
 * other. The table stands in the Room (room-lobby.ts), whose people come and go as they like, so
 * nobody has a seat to be given and someone who joins late plays too. Its pieces are kept apart
 * from the room, and a change sends only what changed, never the whole room's view.
 */
import type { TableLine } from '../open-table/acts.ts';
import type { OwnPiece, ShownPiece } from '../open-table/pieces.ts';

/** From a device at the table, every field unchecked. */
export type TableMessage =
	/** Asks for the whole table: when it comes to it, and when it missed a change. */
	| { type: 'table-get' }
	/** One act (core/open-table/acts.ts). */
	| { type: 'table-act'; act: unknown }
	/** Where a piece is while someone still holds it: passed on, never kept. */
	| { type: 'table-hold'; id: unknown; x: unknown; y: unknown };

/** How many pieces each person has in their hand, by member id; nobody with none. */
export type HandCounts = Record<string, number>;

export type TableServerMessage =
	| {
			type: 'table-all';
			table: string;
			seq: number;
			pieces: ShownPiece[];
			log: TableLine[];
			hands: HandCounts;
			/** This device's own. */
			hand: OwnPiece[];
	  }
	/**
	 * One change by member `by`; `undone` is the line it took back. `hands` and `hand` are there
	 * whole when it changed them, and a piece going into a hand or out of one is `gone` or `set`.
	 */
	| {
			type: 'table-change';
			seq: number;
			by: string;
			set: ShownPiece[];
			gone: string[];
			line?: TableLine;
			undone?: string;
			hands?: HandCounts;
			hand?: OwnPiece[];
	  }
	/** What this device's person saw on looking inside a pile or a bag, as it was at `rev`. */
	| { type: 'table-inside'; id: string; rev: number; pieces: OwnPiece[] }
	| { type: 'table-hold'; by: string; id: string; x: number; y: number };

/** The table's own id, which the device that runs the room makes; none when it isn't one. */
export const readTableId = (raw: unknown): string | undefined =>
	typeof raw === 'string' && /^[\w-]{8,40}$/.test(raw) ? raw : undefined;
