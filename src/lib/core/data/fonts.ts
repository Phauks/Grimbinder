/**
 * The fonts the app ships, and the ones a creator chose for a script or a game (Trevor,
 * 2026-12-22: more font settings for creators; he picked a style that fills each part, and any
 * part changed after). A file names fonts from this list only, never a font file, a link or
 * CSS, so a shared script can't carry one. How each is loaded and named is ui/fonts/catalogue.ts.
 */

/**
 * `display` fonts (all capitals, small capitals or decorative) only suit short names and
 * titles; `both` fonts also work for running text.
 */
export type FontUse = 'display' | 'both';

export const FONT_USE = {
	cinzel: 'display',
	'im-fell-english-sc': 'display',
	'eb-garamond': 'both',
	inter: 'both',
	'atkinson-hyperlegible-next': 'both',
	lexend: 'both',
	andika: 'both',
	opendyslexic: 'both',
	'comic-neue': 'both',
	fraunces: 'both',
	'special-elite': 'display',
	creepster: 'display',
	orbitron: 'display',
	caveat: 'display',
	'pirata-one': 'display',
	'bebas-neue': 'display',
	rye: 'display',
	'josefin-sans': 'display'
} as const satisfies Record<string, FontUse>;
export type FontId = keyof typeof FONT_USE;
export const FONT_IDS = Object.keys(FONT_USE) as FontId[];

/** The parts of a script or game a creator sets fonts for: titles, character names, rules text. */
export const MADE_FONT_ROLES = ['heading', 'character', 'ability'] as const;
export type MadeFontRole = (typeof MADE_FONT_ROLES)[number];
/** A creator's fonts; a part left out takes the reader's own. */
export type MadeFonts = Partial<Record<MadeFontRole, FontId>>;

/** Whether a creator can set this part in this font: rules text takes no display-only font. */
export function isMadeFont(role: MadeFontRole, font: unknown): font is FontId {
	if (typeof font !== 'string' || !Object.hasOwn(FONT_USE, font)) return false;
	return role !== 'ability' || FONT_USE[font as FontId] === 'both';
}

/**
 * The fonts a file names. What this build doesn't know (a font of a later build, another part)
 * is left out, so the text shows in the reader's own font; undefined when nothing is left.
 */
export function readMadeFonts(raw: unknown): MadeFonts | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const given = raw as Record<string, unknown>;
	const fonts: MadeFonts = {};
	for (const role of MADE_FONT_ROLES) {
		const font = given[role];
		if (isMadeFont(role, font)) fonts[role] = font;
	}
	return Object.keys(fonts).length ? fonts : undefined;
}
