import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
import {
	styleTokens,
	THEME_COLORS,
	themeScheme,
	themeTokens,
	type ThemeColorName,
	type ThemeColors
} from '#lib/core/themes/theme-colors.ts';
import { DEFAULT_BOOK_LOOK, isBookLook, knownBookColors } from '#lib/core/themes/book-looks.ts';
import { knownStyles } from '#lib/core/themes/styles.ts';
import { parseHex } from '#lib/core/themes/contrast.ts';
import { FONT_ROLES, isFontFor } from '#lib/ui/fonts/catalogue.ts';
import { isIconSetId } from '#lib/ui/icons/catalogue.ts';
import { colorFor, type CustomColors } from './colors.ts';
import { grimoire } from './grimoire/theme.ts';
import { libraryThemeId } from './registry.ts';
import type { Theme } from './types.ts';

/** A little darker than the page, as the board's edges dim in a light theme. */
const dimmed = (hex: string) =>
	parseHex(hex)
		.map((c) => Math.round(c * 0.9))
		.join(' ');

/**
 * A shared theme as the app draws one: the colours in its file, every other colour worked out
 * from them (core/themes/theme-colors.ts), and the app's own font and icons where it names one
 * this build has.
 */
export function themeOfFile(file: ThemeFile): Theme {
	const { colors, font, icons, book } = file;
	const scheme = themeScheme(colors);
	return {
		id: libraryThemeId(file.id),
		name: file.name,
		colorScheme: scheme,
		palette: {},
		tokens: {
			...themeTokens(colors),
			'--token-face-shade': grimoire.palette['--palette-parchment-400'],
			'--surface-texture':
				'radial-gradient(circle at 50% 25%, var(--surface-glow), var(--surface) 75%)'
		},
		components: {
			...styleTokens(colors),
			...(scheme === 'light' && {
				'--vignette-rgb': dimmed(colors.background),
				// Over a background picture, which is dark: Grimoire's light ink.
				'--picture-heading': grimoire.palette['--palette-gold-400'],
				'--picture-ink': grimoire.palette['--palette-parchment-200'],
				'--picture-ink-muted': grimoire.palette['--palette-parchment-400'],
				'--picture-halo': grimoire.palette['--palette-leather-950']
			})
		},
		fonts: {
			...grimoire.fonts,
			...Object.fromEntries(
				FONT_ROLES.flatMap((role) => (isFontFor(role, font) ? [[role, font]] : []))
			)
		},
		icons: grimoire.icons,
		iconSet: isIconSetId(icons) ? icons : grimoire.iconSet,
		styles: knownStyles(file),
		...(book && {
			book: {
				look: isBookLook(book.look) ? book.look : DEFAULT_BOOK_LOOK,
				colors: knownBookColors(book)
			}
		})
	};
}

/** The colours on screen, a person's own over their theme's, as a theme file names them. */
export function shownColors(theme: Theme, colors: CustomColors): ThemeColors {
	return Object.fromEntries(
		Object.entries(THEME_COLORS).map(([name, token]) => [name, colorFor(theme, colors, token)])
	) as Record<ThemeColorName, string>;
}
