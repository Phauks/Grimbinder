/**
 * The game a new thing opens on (Trevor, 2026-12-26: Last Orders is the main game): New game, a
 * room vote's choice and a scheduled game start on it. It is a Workshop game like any other, so it
 * can be updated and taken apart there, and its file also comes with the app
 * (`features/modes/included-game.ts`), so it plays on a new device and with no connection.
 *
 * Apart from `MAIN_GAME`, which is what a script or character that names no game plays: a file
 * in TPI's format names none, and it is Blood on the Clocktower's.
 *
 * What a list needs before the file has loaded is written here;
 * `features/modes/included-game.test.ts` checks it against the file.
 */
export const FIRST_GAME = {
	id: 'wildheart-last-orders',
	name: 'Last Orders',
	/** Its Workshop item, and the version of it the app brings. */
	item: 'f82v5fq3hi',
	author: 'Wildheart',
	version: 3_000_000,
	/** Its first script. */
	script: 'first-round',
	categories: ['Execution games'],
	players: { min: 5, max: 20 }
} as const;
