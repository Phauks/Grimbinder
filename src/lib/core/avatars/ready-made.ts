/**
 * Ready-made profile pictures (Trevor, 2026-12-22, picked "A: icons" for a tester who had no
 * photo to use): a Phosphor icon on a coloured disc, any icon on any colour (Trevor,
 * 2026-12-24: "no need to hard set"). Not emoji, which are the characters'
 * pictures now, and nothing a character might be mistaken for. Picking one keeps it as the
 * player's own picture, so rooms and other players need nothing new. The drawings are written
 * by `npm run icons` (ui/icons/generated/ready-made.ts) and load with the sheet that shows them.
 */
import { contrastRatio } from '#lib/core/themes/contrast.ts';

export const READY_MADE_PICTURES = [
	'cat',
	'dog',
	'bird',
	'fish-simple',
	'rabbit',
	'butterfly',
	'horse',
	'paw-print',
	'cactus',
	'flower-lotus',
	'clover',
	'tree-evergreen',
	'leaf',
	'campfire',
	'moon-stars',
	'sun-horizon',
	'planet',
	'anchor',
	'compass',
	'sailboat',
	'guitar',
	'piano-keys',
	'beer-stein',
	'coffee'
] as const;
export type ReadyMadePicture = (typeof READY_MADE_PICTURES)[number];

/** The disc colours offered; a person may also pick any other. A picture's own, not the theme's. */
export const READY_MADE_COLOURS = [
	{ id: 'red', hex: '#7a2e2a' },
	{ id: 'gold', hex: '#8a5a1f' },
	{ id: 'green', hex: '#3f6136' },
	{ id: 'teal', hex: '#2f5d62' },
	{ id: 'blue', hex: '#2f4a7a' },
	{ id: 'purple', hex: '#4b3a72' },
	{ id: 'pink', hex: '#8a3462' },
	{ id: 'brown', hex: '#5b3b28' },
	{ id: 'grey', hex: '#49515c' },
	{ id: 'black', hex: '#1f1d1b' },
	{ id: 'cream', hex: '#e9dcc0' }
] as const;
/** The colour chosen before anyone picks one. */
export const FIRST_READY_MADE_COLOUR = '#2f5d62';

const CREAM = '#f4e8d0';
const DARK = '#2a1f14';
/** The icon's box in a 100-wide picture, inside the circle a seat cuts it to. */
const ICON = { at: 20, side: 60 };

/** A disc colour as the picker gives it, `#rrggbb`. */
export function isReadyMadeColour(value: unknown): value is string {
	return typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
}

/** The icon's colour on a disc: cream, or dark where cream would be harder to see. */
export function readyMadeInk(disc: string): string {
	return contrastRatio(disc, CREAM) >= contrastRatio(disc, DARK) ? CREAM : DARK;
}

/** The picture as an SVG, from its icon's drawing (256 wide, in `currentColor`). */
export function readyMadeSvg(disc: string, drawing: string): string {
	const { at, side } = ICON;
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">' +
		`<rect width="100" height="100" fill="${disc}"/>` +
		`<svg x="${at}" y="${at}" width="${side}" height="${side}" viewBox="0 0 256 256" color="${readyMadeInk(disc)}">${drawing}</svg></svg>`
	);
}
