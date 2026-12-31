import type { FontId } from '#lib/core/data/fonts.ts';
import { resolveLetteringFont } from '#lib/ui/preferences.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { screenTheme } from '#lib/ui/themes/screen-theme.svelte.ts';
import { FONTS, fontVariables, loadFont } from './catalogue.ts';
import { madeFonts } from './made-fonts.svelte.ts';

/**
 * Words set in the app's saloon lettering, or in the headings' font when someone chose one
 * (resolveLetteringFont): a script's name where its logo would be, the numbers on the draw's
 * chips. `style` sets the headings' font inside the element it goes on.
 */
export function useLettering(words: () => string) {
	const font = $derived(
		resolveLetteringFont(
			words(),
			preferences.current,
			screenTheme.current ?? preferences.theme,
			madeFonts.current
		)
	);
	const style = $derived(
		Object.entries(fontVariables({ heading: font }))
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ')
	);
	let ready = $state.raw<FontId>();
	$effect(() => {
		const id = font;
		const { displayWeight, family } = FONTS[id];
		let gone = false;
		void loadFont(id)
			.then(() => document.fonts?.load(`${displayWeight} 1em "${family}"`))
			.catch(() => {})
			.then(() => {
				if (!gone) ready = id;
			});
		return () => (gone = true);
	});
	return {
		get font() {
			return font;
		},
		get style() {
			return style;
		},
		/** The font whose letters are in, so words fitted to a box can be fitted again. */
		get ready() {
			return ready;
		}
	};
}
