import type { MadeFonts } from '#lib/core/data/fonts.ts';
import { fontVariables, loadFont } from '#lib/ui/fonts/catalogue.ts';
import { resolveFonts, type Preferences } from '#lib/ui/preferences.ts';
import { tokenVariables } from '#lib/ui/token/token-appearance.ts';
import { colorFor } from './colors.ts';
import type { CssVariable, Theme } from './types.ts';

let written: CssVariable[] = [];

const VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';
let gesturesBlocked = false;

/**
 * Pinch to zoom (Settings > Text, off by default). Android honours the viewport's
 * user-scalable=no; iOS ignores it, so base.css limits touches to panning
 * (`html:not([data-zoom='on'])`) and Safari's own gesture events are cancelled here.
 */
function applyZoom(allow: boolean, root: HTMLElement) {
	root.dataset.zoom = allow ? 'on' : 'off';
	const doc = root.ownerDocument;
	doc
		.querySelector('meta[name="viewport"]')
		?.setAttribute('content', allow ? VIEWPORT : `${VIEWPORT}, maximum-scale=1, user-scalable=no`);
	if (gesturesBlocked) return;
	gesturesBlocked = true;
	for (const type of ['gesturestart', 'gesturechange']) {
		doc.addEventListener(
			type,
			(event) => {
				if (root.dataset.zoom !== 'on') event.preventDefault();
			},
			{ passive: false }
		);
	}
}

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
	const variables: Record<CssVariable, string> = {
		...theme.palette,
		...theme.tokens,
		...theme.components,
		...prefs.colors,
		...tokenVariables(prefs.tokenAppearance),
		...fontVariables(fonts, prefs.boldText),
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
	root.dataset.textAlign = prefs.textAlign;
	root.toggleAttribute('data-letter-spacing', prefs.letterSpacing > 0);
	root.style.colorScheme = theme.colorScheme;
	applyZoom(prefs.allowZoom, root);
	// The phone's status bar (and an installed app's title bar) takes the surface colour.
	const themeColor = root.ownerDocument.querySelector('meta[name="theme-color"]');
	themeColor?.setAttribute('content', colorFor(theme, prefs.colors, '--surface'));
	// Only the fonts in use are fetched; Settings loads the rest for its previews.
	for (const font of new Set(Object.values(fonts))) void loadFont(font);
}
