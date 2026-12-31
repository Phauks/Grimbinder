import type { MadeFonts } from '#lib/core/data/fonts.ts';
import { fontVariables, loadFont, titleVariables } from '#lib/ui/fonts/catalogue.ts';
import {
	resolveFonts,
	resolveTitleFont,
	TITLE_FONT,
	type Preferences
} from '#lib/ui/preferences.ts';
import { tokenVariables } from '#lib/ui/token/token-appearance.ts';
import { colorFor } from './colors.ts';
import type { CssVariable, Theme } from './types.ts';

let written: CssVariable[] = [];

/**
 * Applies a theme and the user's overrides to `<html>` without a reload: sets `data-theme`,
 * writes the theme's palette, semantic and component tokens, then the user's font and text
 * size choices, so user overrides always win. `made` is the fonts of the script on screen.
 */
export function applyAppearance(
	theme: Theme,
	prefs: Preferences,
	made?: MadeFonts,
	root = document.documentElement
) {
	const fonts = resolveFonts(prefs, theme, made);
	const title = resolveTitleFont(prefs, theme, made);
	const variables: Record<CssVariable, string> = {
		...theme.palette,
		...theme.tokens,
		...theme.components,
		...prefs.colors,
		...tokenVariables(prefs.tokenAppearance),
		...fontVariables(fonts, prefs.boldText),
		...titleVariables(title, fonts.heading, prefs.boldText),
		'--text-scale': String(prefs.textScale),
		'--letter-spacing': `${prefs.letterSpacing}em`,
		// WCAG 1.4.12 asks for 0.16em between words where letters get 0.12em.
		'--word-spacing': `${Math.round(prefs.letterSpacing * (4 / 3) * 1000) / 1000}em`,
		'--line-spacing': String(prefs.lineSpacing),
		'--text-weight': prefs.boldText ? '600' : '400',
		'--icon-scale': String(prefs.iconScale),
		'--character-icon-scale': String(prefs.characterIconScale),
		'--text-align': prefs.textAlign === 'justify' ? 'justify' : 'start'
	};

	// Clear tokens the previous theme set that this one does not.
	for (const name of written) if (!(name in variables)) root.style.removeProperty(name);
	for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
	written = Object.keys(variables) as CssVariable[];

	root.dataset.theme = theme.id;
	root.toggleAttribute('data-quiet-headings', !!theme.quietHeadings && !prefs.colors['--heading']);
	root.toggleAttribute('data-sign-titles', title === TITLE_FONT);
	root.dataset.textAlign = prefs.textAlign;
	root.toggleAttribute('data-letter-spacing', prefs.letterSpacing > 0);
	root.toggleAttribute('data-roomy-text', prefs.letterSpacing > 0 || prefs.lineSpacing > 1);
	root.style.colorScheme = theme.colorScheme;
	// For styles that differ on light and dark themes: CSS `light-dark()` can't be used, as the
	// build rewrites it to follow only a `color-scheme` set in a stylesheet.
	root.dataset.colorScheme = theme.colorScheme;
	// The phone's status bar (and an installed app's title bar) takes the surface colour.
	const themeColor = root.ownerDocument.querySelector('meta[name="theme-color"]');
	themeColor?.setAttribute('content', colorFor(theme, prefs.colors, '--surface'));
	// Only the fonts in use are fetched; Settings loads the rest for its previews.
	for (const font of new Set([title, ...Object.values(fonts)])) void loadFont(font);
}
