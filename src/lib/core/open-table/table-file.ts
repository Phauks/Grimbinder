/**
 * A table in a file (plan M254; Trevor, 2027-01-01, picked "Yes, table file"): the pieces of an
 * open table where they lie, as the Library keeps it and any room opens it. One made here and one
 * brought in from elsewhere are the same kind of file.
 *
 *     { "kind": "table", "format": 1, "id": "main-street", "name": "Main Street",
 *       "size": { "width": 160, "height": 100 },
 *       "pieces": [
 *         { "shape": "card", "x": 20, "y": 50, "turn": 0, "down": true, "pile": [
 *           { "front": { "words": "Bakery", "picture": { "file": "https://…" } }, "back": {} }
 *         ] }
 *       ] }
 *
 * Pieces are listed from the bottom up. A picture is an https link, or one square of a sheet at
 * one. A part added to the format later is optional, and a build that doesn't know it leaves it
 * out.
 */
import { isObject } from '../data/validate.ts';
import { fileBooks, type FileBook } from './books.ts';
import {
	isTableSize,
	MAX_TABLE_NAME,
	readFilePieces,
	readSize,
	readWords,
	type FilePiece
} from './loaded.ts';
import type { Size } from './pieces.ts';
import { readSeating, type Seating } from './places.ts';
import { TABLE_KIND } from './table-kind.ts';

/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const TABLE_FORMAT = 1;
/** The largest table file, in characters of JSON; the account keeps files a little larger. */
export const MAX_TABLE_CHARS = 8_000_000;
export const MAX_TABLE_AUTHOR = 60;
export const MAX_TABLE_ABOUT = 2000;

export const MAX_TABLE_PLAYERS = 20;
export interface TablePlayers {
	min: number;
	max: number;
}

/** What is in the file besides what it is called. */
export interface TableContents {
	author?: string;
	about?: string;
	/** How many can play it. */
	players?: TablePlayers;
	size: Size;
	pieces: FilePiece[];
	/** Where people sit, with nobody there yet. */
	seating?: Seating;
	/** The rulebooks beside it. */
	books?: FileBook[];
	/** Someone else's work, brought in from another app: it is theirs to publish, not this person's. */
	imported?: true;
}

export interface SavedTable extends TableContents {
	kind: typeof TABLE_KIND;
	format: typeof TABLE_FORMAT;
	id: string;
	name: string;
}

/** Why a file isn't a table this app can open. */
export type TableProblem =
	'not-table' | 'other-format' | 'too-large' | 'no-id' | 'no-name' | 'no-pieces';
export type TableRead = { ok: true; table: SavedTable } | { ok: false; problem: TableProblem };

function readPlayers(raw: unknown): TablePlayers | undefined {
	if (!isObject(raw)) return undefined;
	const [min, max] = [Number(raw.min), Number(raw.max)];
	const fits = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_TABLE_PLAYERS;
	return fits(min) && fits(max) && min <= max ? { min, max } : undefined;
}

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const fail = (problem: TableProblem): TableRead => ({ ok: false, problem });

/**
 * The table in parsed JSON, with only what a table may have, or what is wrong with it. `length`
 * is the file's, if known.
 */
export function readSavedTable(raw: unknown, length?: number): TableRead {
	if (!isObject(raw) || raw.kind !== TABLE_KIND) return fail('not-table');
	if (raw.format !== TABLE_FORMAT) return fail('other-format');
	if ((length ?? JSON.stringify(raw).length) > MAX_TABLE_CHARS) return fail('too-large');
	if (typeof raw.id !== 'string' || !ID.test(raw.id)) return fail('no-id');
	const name = readWords(raw.name, MAX_TABLE_NAME);
	if (!name) return fail('no-name');
	const contents = readContents(raw);
	if (!contents?.pieces.length) return fail('no-pieces');
	return {
		ok: true,
		table: { kind: TABLE_KIND, format: TABLE_FORMAT, id: raw.id, name, ...contents }
	};
}

/** What is in a table file, or in one still being made, which may have no pieces yet. */
export function readContents(raw: unknown): TableContents | undefined {
	if (!isObject(raw)) return undefined;
	const size = readSize(raw.size);
	const pieces = size && isTableSize(size) ? readFilePieces(raw.pieces, size) : undefined;
	if (!size || !pieces) return undefined;
	const author = readWords(raw.author, MAX_TABLE_AUTHOR);
	const about = readWords(raw.about, MAX_TABLE_ABOUT);
	const players = readPlayers(raw.players);
	const seating = readSeating(raw.seating, size);
	const books = fileBooks(raw.books);
	return {
		...(author ? { author } : {}),
		...(about ? { about } : {}),
		...(players ? { players } : {}),
		size,
		pieces,
		...(seating ? { seating } : {}),
		...(books.length ? { books } : {}),
		...(raw.imported === true ? { imported: true } : {})
	};
}

/** The table as file text, as Download saves it and the Library keeps it. */
export const savedTableText = (table: SavedTable): string => JSON.stringify(table);
