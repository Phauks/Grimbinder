/**
 * The room's Public Town displays, as the Storyteller sees them in Players (Trevor,
 * 2026-12-18): each one the room has seen, by a number it keeps ("Public Town 2") or the name
 * the Storyteller gave it, whether it is connected now, and how it draws the board. The
 * Storyteller can rename one or remove it; a removed display is forgotten and closed, and joins
 * again as a new one if its link is opened again.
 */

/** A display the room has seen, by its id (the start of its key's hash, as a phone's is). */
export interface TownRecord {
	/** Its number among the room's displays, from 1, kept while it is listed. */
	n: number;
	/** The Storyteller's name for it; without one it is shown by its number. */
	name?: string;
}

export type TownBook = Record<string, TownRecord>;

/** A display as the Storyteller's device lists it. */
export interface TownEntry extends TownRecord {
	id: string;
	/** Connected now. */
	here: boolean;
	/** While connected: it draws the board in the Storyteller's shape, not filling its screen. */
	shape?: boolean;
}

/** To the Storyteller's device: the room's displays, sent whenever one changes. */
export interface TownsView {
	type: 'towns';
	towns: TownEntry[];
}

/** The longest name the Storyteller can give a display. */
export const TOWN_NAME_MAX = 40;

const ID = /^[0-9a-f]{24}$/;

/** A display's id as the room works it out from its key's hash; a phone's is made the same way. */
export function townId(keyHash: string): string {
	return keyHash.slice(0, 24);
}

/** Lists a display the first time it joins, with the lowest number not in use. */
export function addTown(book: TownBook, id: string): TownBook {
	if (book[id]) return book;
	const used = new Set(Object.values(book).map((t) => t.n));
	let n = 1;
	while (used.has(n)) n++;
	return { ...book, [id]: { n } };
}

/**
 * Names a listed display; a name of only spaces gives it back its number. Anything else (no
 * such display, not a string) changes nothing.
 */
export function renameTown(book: TownBook, id: unknown, name: unknown): TownBook {
	if (typeof id !== 'string' || !book[id] || typeof name !== 'string') return book;
	const trimmed = name.trim().slice(0, TOWN_NAME_MAX);
	const { name: _old, ...rest } = book[id];
	void _old;
	return { ...book, [id]: trimmed ? { ...rest, name: trimmed } : rest };
}

/** Forgets a display; its number is free for the next one. */
export function removeTown(book: TownBook, id: unknown): TownBook {
	if (typeof id !== 'string' || !book[id]) return book;
	const { [id]: _gone, ...rest } = book;
	void _gone;
	return rest;
}

/** A display's id from a message, or undefined when it isn't one. */
export function parseTownId(value: unknown): string | undefined {
	return typeof value === 'string' && ID.test(value) ? value : undefined;
}

/**
 * The Storyteller's list: every listed display by number, with whether it is connected and, if
 * so, how it draws the board (`here` maps a connected display's id to its `shape`).
 */
export function townsView(book: TownBook, here: ReadonlyMap<string, boolean>): TownsView {
	const towns = Object.entries(book)
		.map(([id, town]): TownEntry => {
			const on = here.has(id);
			return { id, ...town, here: on, ...(on && here.get(id) ? { shape: true } : {}) };
		})
		.sort((a, b) => a.n - b.n);
	return { type: 'towns', towns };
}
