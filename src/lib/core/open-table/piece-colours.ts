import { contrastRatio } from '#lib/core/themes/contrast.ts';

/** The ready-made colours of a new piece; any other comes from the device's own picker. */
export const PIECE_COLOURS = [
	{ id: 'red', colour: '#c0392b' },
	{ id: 'orange', colour: '#d9762b' },
	{ id: 'yellow', colour: '#f0c75e' },
	{ id: 'green', colour: '#2f7d4f' },
	{ id: 'teal', colour: '#1f8a8a' },
	{ id: 'blue', colour: '#2f5d9b' },
	{ id: 'purple', colour: '#6b4a9e' },
	{ id: 'white', colour: '#f2ead8' },
	{ id: 'black', colour: '#26232b' }
] as const;

/** A playing card, and its suits' own colours, dark enough on it for small words. */
export const PLAYING_CARD = {
	card: '#f7f2e6',
	black: '#1c1a21',
	red: '#a3241c',
	green: '#1f6b3a',
	blue: '#1f4f8f',
	gold: '#7d5200',
	purple: '#5b3a8c'
} as const;

/** A piece whose picture couldn't be copied, with its name on it instead. */
export const NO_PICTURE_COLOUR = '#5b5563';

/** A plain block that a script puts on the table. */
export const SCRIPT_PIECE = '#c8c8c8';

/** A button of an imported table's script whose maker gave it no colours. */
export const SCRIPT_BUTTON = { ground: '#ffffff', ink: '#000000' } as const;

/**
 * A game's own screen: behind it, as its maker saw it over a dark table, and what its maker gave
 * no colours, such as a button, a toggle's box and the words.
 */
export const SCREEN_LOOK = {
	ground: '#26232b',
	box: '#ffffff',
	tick: '#1c1a21',
	ink: '#323232',
	clear: '#00000000'
} as const;

/**
 * A piece's words on its colour: white or black, whichever reads better. On any colour at all
 * one of the two is past the 4.5 to 1 that small words need, which softer inks can't promise.
 */
export const pieceInk = (colour: string): string =>
	contrastRatio(colour, '#ffffff') >= contrastRatio(colour, '#000000') ? '#ffffff' : '#000000';
