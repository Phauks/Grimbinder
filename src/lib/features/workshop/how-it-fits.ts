import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';

/**
 * Where each kind of Workshop item sits on How It Fits Together (plan M223): what a game holds, what
 * a script holds in it, and what goes with any game. how-it-fits.test.ts fails on a kind left out.
 */
export const FITS = {
	/** A game's own row, over everything it holds. */
	game: ['game'],
	/** A script's own row, over what it holds. */
	script: ['script'],
	inScript: ['character', 'collection', 'art-pack'],
	moreScripts: ['connector', 'converter'],
	rules: ['game-mode', 'special-rule'],
	extras: ['data-pack', 'info-tokens', 'achievements'],
	any: [
		'background',
		'theme',
		'sound-pack',
		'nomination-clock',
		'dice-set',
		'laurel',
		'laurel-motion'
	],
	/** Holds any of the others. */
	bundle: ['bundle']
} as const satisfies Record<string, readonly WorkshopKind[]>;
