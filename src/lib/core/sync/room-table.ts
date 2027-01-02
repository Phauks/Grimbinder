/**
 * The open table in a room (core/open-table, plan M204): what its devices and the room say to each
 * other. The table stands in the Room (room-lobby.ts), whose people come and go as they like, so
 * nobody has a seat to be given and someone who joins late plays too. Its pieces are kept apart
 * from the room, and a change sends only what changed, never the whole room's view.
 */
import type { TableLine } from '../open-table/acts.ts';
import type { ButtonChange, ScriptButton } from '../open-table/script-buttons.ts';
import type { ScreenChange, TableScreen } from '../open-table/screens.ts';
import type { ScriptFeed, ScriptsWait } from '../open-table/script-change.ts';
import type { CardsState, ListedCard } from '../open-table/card-list.ts';
import type { OwnPiece, ShownPiece, Size } from '../open-table/pieces.ts';

/** From a device at the table, every field unchecked. */
export type TableMessage =
	/** Asks for the whole table: when it comes to it, and when it missed a change. */
	| { type: 'table-get' }
	/** One act (core/open-table/acts.ts). */
	| { type: 'table-act'; act: unknown }
	/** Where a piece is while someone still holds it: passed on, never kept. */
	| { type: 'table-hold'; id: unknown; x: unknown; y: unknown }
	/**
	 * Presses a button the table's scripts put out, or writes `text` in a box of theirs; or
	 * presses a part of one of its screens (`pressId`), `text` being what it is set to.
	 */
	| { type: 'table-press'; id: unknown; text?: string }
	/** Asks for the list of the game's cards, on coming to read it. */
	| { type: 'table-cards' };

/** From the device that runs the room: whether people may read the list of the game's cards. */
export type TableHostMessage = { type: 'table-cards-show'; on: unknown };

/** From the device that runs the room, for the table's scripts that run on it; all unchecked. */
export type TableScriptMessage =
	/** Asks for every piece with both its sides, and to hear of each change from now on. */
	| { type: 'table-script-start' }
	| { type: 'table-script-stop' }
	/** What the scripts changed since `turn` (`ScriptFeed`), to be answered when it has an `n`. */
	| { type: 'table-script-change'; turn: unknown; n?: unknown; change: unknown }
	/** Shows this to everyone at the table, or to the member `to` alone. */
	| { type: 'table-script-say'; words: unknown; loud?: unknown; to?: unknown }
	| { type: 'table-script-buttons'; set: unknown; gone: unknown; all?: unknown }
	| { type: 'table-script-screens'; set: unknown; gone: unknown; all?: unknown };

/** To that device alone. */
export interface TableScriptFeed {
	type: 'table-script';
	feed: ScriptFeed | ScriptsWait;
}

/** How many pieces each person has in their hand, by member id; nobody with none. */
export type HandCounts = Record<string, number>;

export type TableServerMessage =
	| {
			type: 'table-all';
			table: string;
			seq: number;
			/** What it was opened from, when it was, and how big it is then. */
			name?: string;
			size: Size;
			pieces: ShownPiece[];
			log: TableLine[];
			hands: HandCounts;
			/** This device's own. */
			hand: OwnPiece[];
			/** Those of the table's scripts, when there are any. */
			buttons?: ScriptButton[];
			/** Its own screens, as this device's person may see them. */
			screens?: TableScreen[];
			/** Its scripts run, so the device that runs the room is sent every hand. */
			scripts?: true;
			cards: CardsState;
	  }
	/** The host let people read the list of its cards, or stopped it. */
	| { type: 'table-cards-are'; cards: CardsState }
	/** Some of that list, in its order, to who asked: part `part` of `of`. */
	| { type: 'table-cards'; part: number; of: number; cards: ListedCard[] }
	| ({ type: 'table-buttons' } & ButtonChange)
	| ({ type: 'table-screens' } & ScreenChange)
	/** What the table's scripts tell this device's person; `loud` is not to be missed. */
	| { type: 'table-said'; words: string; loud?: true }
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
			/** Lines that can't be undone any more. */
			final?: string[];
			hands?: HandCounts;
			hand?: OwnPiece[];
	  }
	/** What this device's person saw on looking inside a pile or a bag, as it was at `rev`. */
	| { type: 'table-inside'; id: string; rev: number; pieces: OwnPiece[] }
	| { type: 'table-hold'; by: string; id: string; x: number; y: number };

const FOR_THE_TABLE = {
	'table-all': true,
	'table-buttons': true,
	'table-cards': true,
	'table-cards-are': true,
	'table-change': true,
	'table-hold': true,
	'table-inside': true,
	'table-said': true,
	'table-screens': true
} satisfies Record<TableServerMessage['type'], true>;
export const isForTheTable = (message: { type: string }): message is TableServerMessage =>
	Object.hasOwn(FOR_THE_TABLE, message.type);

/**
 * A table opened from a file (core/open-table/loaded.ts), put in the room by the device that runs
 * it: its pieces, then its pictures one by one, each named by the SHA-256 of its bytes.
 */
export const MAX_TABLE_FILE_BYTES = 4_000_000;
export const MAX_TABLE_PICTURE_BYTES = 1_500_000;
/** A sheet of 70 cards is up to 16 of them. Slay the Spire needs 417, and Root 572. */
export const MAX_TABLE_PICTURES = 600;
/** All of its pictures together. */
export const MAX_TABLE_PICTURES_BYTES = 150_000_000;

export const roomTablePath = (code: string): string => `/api/room/${code}/table`;
export const roomTablePicturePath = (code: string, hash: string): string =>
	`${roomTablePath(code)}/${hash}`;

/** Where the room is told which of the pictures its pieces wait for are there (late-pictures.ts). */
export const roomTableCamePath = (code: string): string => `${roomTablePath(code)}/came`;

/** What a path of the room's table names; undefined for any other. */
export interface RoomTablePath {
	code: string;
	/** One of its pictures. */
	hash?: string;
	/** The pictures that came. With neither, it is the table itself. */
	came?: true;
}

export function parseRoomTablePath(pathname: string): RoomTablePath | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/table(?:\/(?:([0-9a-f]{64})|(came)))?$/);
	if (!match) return undefined;
	const [, code, hash, came] = match;
	return { code, ...(hash ? { hash } : {}), ...(came ? { came: true as const } : {}) };
}

/** The table's own id, which the device that runs the room makes; none when it isn't one. */
export const readTableId = (raw: unknown): string | undefined =>
	typeof raw === 'string' && /^[\w-]{8,40}$/.test(raw) ? raw : undefined;
