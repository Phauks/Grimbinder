/**
 * The guesses of each game this page has open, shared by the Grim and Notes tabs, so a guess
 * made on one shows on the other at once, as the seat notes do (seat-notes.svelte.ts). Saved on
 * this device only (grim-guesses.ts).
 */
import { forgetGuesses as forgetKept, readGuesses, writeGuesses } from './grim-guesses.ts';
import type { Guesses } from './grim-guesses.ts';

// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache of reactive objects, never read reactively itself
const open = new Map<string, GameGuesses>();

class GameGuesses {
	guesses = $state.raw<Guesses>({});
	constructor(room: string) {
		this.guesses = readGuesses(room);
	}
}

/** The game's guesses, read from the device the first time. */
export function gameGuesses(room: string): { readonly guesses: Guesses } {
	return openGuesses(room);
}

function openGuesses(room: string): GameGuesses {
	let book = open.get(room);
	if (!book) {
		book = new GameGuesses(room);
		open.set(room, book);
	}
	return book;
}

export function saveGuesses(room: string, guesses: Guesses): void {
	openGuesses(room).guesses = guesses;
	writeGuesses(room, guesses);
}

/** Throws a game's guesses away, on this device and on any page that has them open. */
export function forgetGuesses(room: string): void {
	openGuesses(room).guesses = {};
	forgetKept(room);
}
