/**
 * Ready-made profile pictures (Trevor, 2026-12-22, picked "A: icons" for a tester who had no
 * photo to use): a cream Phosphor icon on a coloured disc. Not emoji, which are the characters'
 * pictures now, and nothing a character might be mistaken for. Picking one keeps it as the
 * player's own picture, so rooms and other players need nothing new. The drawings are written
 * by `npm run icons` (ui/icons/generated/ready-made.ts) and load with the sheet that shows them.
 */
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

/** The discs' colours, dark enough for the cream icon; a picture's own, not the theme's. */
const DISCS = ['#7a2e2a', '#2f5d62', '#8a5a1f', '#4b3a72', '#3f6136', '#2f4a7a'];
const INK = '#f4e8d0';
/** The icon's box in a 100-wide picture, inside the circle a seat cuts it to. */
const ICON = { at: 20, side: 60 };

/** The disc's colour: shifted one along each row, so no two neighbours match in 4 or 6 columns. */
export function discColour(index: number): string {
	return DISCS[(index + Math.floor(index / 6)) % DISCS.length];
}

/** The picture as an SVG, from its icon's drawing (256 wide, in `currentColor`). */
export function readyMadeSvg(index: number, drawing: string): string {
	const { at, side } = ICON;
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">' +
		`<rect width="100" height="100" fill="${discColour(index)}"/>` +
		`<svg x="${at}" y="${at}" width="${side}" height="${side}" viewBox="0 0 256 256" color="${INK}">${drawing}</svg></svg>`
	);
}
