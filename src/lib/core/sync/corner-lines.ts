/**
 * The lines of the game's info on the board and in the corner of a player's grim, each shown
 * or not as the Storyteller chooses in Theme > Board (Trevor, 2026-10-24; the eyes in Game info
 * that did the same went 2026-12-24: "Eyeballs in game info don't matter anymore? Can we
 * remove"). The script's name has no choice, since it opens Game info.
 */
export const CORNER_LINES = [
	'game',
	'author',
	'version',
	'storyteller',
	'players',
	'mode',
	'rules',
	'join-code',
	'phase',
	'game-time',
	'watchers'
] as const;
export type CornerLine = (typeof CORNER_LINES)[number];
