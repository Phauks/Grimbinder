import type { FontId } from '#lib/core/data/fonts.ts';
import type { BookLook, OwnBookColors } from '#lib/core/themes/book-looks.ts';
import type { ThemeStyles } from '#lib/core/themes/styles.ts';
import type { SemanticToken } from '#lib/core/themes/tokens.ts';
import type { FontRole } from '#lib/ui/fonts/catalogue.ts';
import type { IconSetId, IconSlot } from '#lib/ui/icons/catalogue.ts';

export type CssVariable = `--${string}`;

export interface Theme {
	id: string;
	name: string;
	colorScheme: 'dark' | 'light';
	/** Raw colours, named by what they are (`--palette-parchment-200`). */
	palette: Record<CssVariable, string>;
	/** Semantic tokens: hex colours or `var(--palette-*)` references for colours. */
	tokens: Record<SemanticToken, string> & Record<CssVariable, string>;
	/** Optional overrides of component tokens (src/lib/ui/tokens/components.css). */
	components?: Record<CssVariable, string>;
	/** Headings below the page's name are in the text's colour, unless someone chose one. */
	quietHeadings?: true;
	/** The theme's font for every role (see FONT_ROLE_INFO). */
	fonts: Record<FontRole, FontId>;
	/** Slot -> Iconify id; ids must be one of the slot's catalogue choices. */
	icons: Partial<Record<IconSlot, string>>;
	iconSet: IconSetId;
	/** Its button, tab and heading styles; the default for a part it leaves out. */
	styles?: Partial<ThemeStyles>;
	/** The look its book has, and the colours it changes in it; the first look without one. */
	book?: { look: BookLook; colors: OwnBookColors };
}
