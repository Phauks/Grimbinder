/**
 * The open table in a room (core/open-table, plan M204): what its devices and the room say to each
 * other. The table stands in the Room (room-lobby.ts), whose people come and go as they like, so
 * nobody has a seat to be given and someone who joins late plays too. Its pieces are kept apart
 * from the room, and a change sends only what changed, never the whole room's view.
 */
import type { TableLine } from '../open-table/acts.ts';
import type { ButtonChange, ScriptButton } from '../open-table/script-buttons.ts';
import type { ScriptFeed, ScriptsWait } from '../open-table/script-change.ts';
import type { CardsState, ListedCard } from '../open-table/card-list.ts';
import type { OwnPiece, ShownPiece, Size } from '../open-table/pieces.ts';
import type { HiddenArea } from '../open-table/hidden-areas.ts';
import type { Known } from '../open-table/known.ts';
import type { Held } from '../open-table/told.ts';
import type { Seating } from '../open-table/places.ts';

/** From a device at the table, every field unchecked. */
export type TableMessage =
	/** Asks for the whole table: when it comes to it, and when it missed a change. */
	| { type: 'table-get' }
	/** One act (core/open-table/acts.ts). */
	| { type: 'table-act'; act: unknown }
	/** Where a piece is while someone still holds it: passed on, never kept. */
	| { type: 'table-hold'; id: unknown; x: unknown; y: unknown }
	/** Presses a button the table's scripts put out, or writes `text` in a box of theirs. */
	| { type: 'table-press'; id: unknown; text?: string }
	/** Asks for the list of the game's cards, on coming to read it. */
	| { type: 'table-cards' };

/** From the device that runs the room. */
export type TableHostMessage =
	/** Whether people may read the list of the game's cards. */
	| { type: 'table-cards-show'; on: unknown }
	/** What everyone is told of each hand (core/open-table/known.ts). */
	| { type: 'table-hands-known'; known: unknown };

/** From the device that runs the room, for the table's scripts that run on it; all unchecked. */
export type TableScriptMessage =
	/** Asks for every piece with both its sides, and to hear of each change from now on. */
	| { type: 'table-script-start' }
	| { type: 'table-script-stop' }
	/** What the scripts changed since `turn` (`ScriptFeed`), to be answered when it has an `n`. */
	| { type: 'table-script-change'; turn: unknown; n?: unknown; change: unknown }
	/** Shows this to everyone at the table, or to the member `to` alone. */
	| { type: 'table-script-say'; words: unknown; loud?: unknown; to?: unknown }
	| { type: 'table-script-buttons'; set: unknown; gone: unknown; all?: unknown };

/** To that device alone. */
export interface TableScriptFeed {
	type: 'table-script';
	feed: ScriptFeed | ScriptsWait;
}

/**
 * What everyone is told of each person's hand, by member id: nobody with an empty one, and nobody
 * at all where hands are kept secret.
 */
export type ToldHands = Readonly<Record<string, Held>>;
/** What a device is told of the hidden areas its person doesn't see into, by their ids. */
export type ToldAreas = Readonly<Record<string, Held>>;

export type TableServerMessage =
	| {
			type: 'table-all';
			table: string;
			seq: number;
			/** What it was opened from, when it was, and how big it is then. */
			name?: string;
			size: Size;
			seating?: Seating;
			/** Where each part that only some see into is, and who does: everyone is told that much. */
			hidden?: readonly HiddenArea[];
			pieces: ShownPiece[];
			log: TableLine[];
			handsKnown: Known;
			hands: ToldHands;
			areas?: ToldAreas;
			/** This device's own. */
			hand: OwnPiece[];
			/** Those of the table's scripts, when there are any. */
			buttons?: ScriptButton[];
			/** Its scripts run, so the device that runs the room is sent every hand. */
			scripts?: true;
			cards: CardsState;
	  }
	/** Someone sat down. */
	| { type: 'table-seating'; seating: Seating }
	/** The host let people read the list of its cards, or stopped it. */
	| { type: 'table-cards-are'; cards: CardsState }
	/** Some of that list, in its order, to who asked: part `part` of `of`. */
	| { type: 'table-cards'; part: number; of: number; cards: ListedCard[] }
	| ({ type: 'table-buttons' } & ButtonChange)
	/** What the table's scripts tell this device's person; `loud` is not to be missed. */
	| { type: 'table-said'; words: string; loud?: true }
	/**
	 * One change by member `by`, or by nobody when this person isn't told who did something; `undone` is the line it took back. `hands` and `hand` are there
	 * whole when it changed them. A piece going into a hand, or into a hidden area this person doesn't
	 * see into, is `gone`, and `set` as it comes out.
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
			hands?: ToldHands;
			/** Whole too, when it changed any of them. */
			areas?: ToldAreas;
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
	'table-seating': true
} satisfies Record<TableServerMessage['type'], true>;
export const isForTheTable = (message: { type: string }): message is TableServerMessage =>
	Object.hasOwn(FOR_THE_TABLE, message.type);

/**
 * A table opened from a file (core/open-table/loaded.ts), put in the room by the device that runs
 * it: its pictures one by one, each named by the SHA-256 of its bytes, then its pieces.
 */
export const MAX_TABLE_FILE_BYTES = 4_000_000;
export const MAX_TABLE_PICTURE_BYTES = 1_500_000;
/** A sheet of 70 cards is up to 16 of them; the most any mod tried needs is 138. */
export const MAX_TABLE_PICTURES = 240;
/** All of its pictures together. */
export const MAX_TABLE_PICTURES_BYTES = 40_000_000;

export const roomTablePath = (code: string): string => `/api/room/${code}/table`;
export const roomTablePicturePath = (code: string, hash: string): string =>
	`${roomTablePath(code)}/${hash}`;

/** What a path of the room's table names: a picture, or its pieces; undefined for any other. */
export function parseRoomTablePath(pathname: string): { code: string; hash?: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/table(?:\/([0-9a-f]{64}))?$/);
	return match ? { code: match[1], ...(match[2] ? { hash: match[2] } : {}) } : undefined;
}

/** The table's own id, which the device that runs the room makes; none when it isn't one. */
export const readTableId = (raw: unknown): string | undefined =>
	typeof raw === 'string' && /^[\w-]{8,40}$/.test(raw) ? raw : undefined;
