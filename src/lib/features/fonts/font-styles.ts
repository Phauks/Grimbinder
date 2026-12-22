import type { MadeFonts } from '#lib/core/data/fonts.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';

/** A look that fills every part at once (Trevor picked this, 2026-12-22); any part can change after. */
export interface FontStyle {
	id: string;
	label: PlainMessageKey;
	fonts: MadeFonts;
}

const style = (
	id: string,
	label: PlainMessageKey,
	title: MadeFonts['heading'],
	text: MadeFonts['ability']
) =>
	({ id, label, fonts: { heading: title, character: title, ability: text } }) satisfies FontStyle;

/** The first sets no fonts: each reader's own show. */
export const FONT_STYLES: readonly FontStyle[] = [
	{ id: 'standard', label: 'fonts.style.standard', fonts: {} },
	style('storybook', 'fonts.style.storybook', 'fraunces', 'andika'),
	style('detective', 'fonts.style.detective', 'special-elite', 'inter'),
	style('horror', 'fonts.style.horror', 'creepster', 'atkinson-hyperlegible-next'),
	style('science-fiction', 'fonts.style.scienceFiction', 'orbitron', 'lexend'),
	style('gothic', 'fonts.style.gothic', 'pirata-one', 'eb-garamond'),
	style('poster', 'fonts.style.poster', 'bebas-neue', 'inter')
];

/** The style these fonts are, or undefined for a mix of one's own. */
export function styleOf(fonts: MadeFonts): FontStyle | undefined {
	return FONT_STYLES.find(
		({ fonts: set }) =>
			set.heading === fonts.heading &&
			set.character === fonts.character &&
			set.ability === fonts.ability
	);
}
