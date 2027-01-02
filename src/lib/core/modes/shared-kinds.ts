/** Every kind of file people share, as the Workshop and the Library name them. */
export const SHARED_KINDS = [
	'game',
	'game-mode',
	'special-rule',
	'script',
	'character',
	'collection',
	'bundle',
	'art-pack',
	'background',
	'sound-pack',
	'data-pack',
	'achievements',
	'laurel',
	'laurel-motion',
	'info-tokens',
	'theme',
	'nomination-clock',
	'dice-set',
	'connector',
	'converter'
] as const;
export type SharedKind = (typeof SHARED_KINDS)[number];
