import type { MadeFonts } from '#lib/core/data/fonts.ts';
import { FONTS, loadFont } from './catalogue.ts';

/**
 * The fonts of the script on screen, as its creator chose them (Trevor, 2026-12-22). The layout
 * writes them on the page, under the reader's own picks, so the screen's title, tokens, dialogs
 * and sheets take them too.
 */
class ScreenFonts {
	current = $state.raw<MadeFonts | undefined>();
	/** Which screen showed `current`; see ScreenTheme. */
	#shownBy: object | undefined;

	/** Shows `fonts`; returns what takes them away again, unless a newer screen has its own. */
	show(fonts: MadeFonts | undefined): () => void {
		const screen = {};
		this.#shownBy = screen;
		this.current = fonts;
		return () => {
			if (this.#shownBy !== screen) return;
			this.#shownBy = undefined;
			this.current = undefined;
		};
	}
}

export const madeFonts = new ScreenFonts();

/**
 * Shows a screen's script in its creator's fonts while the calling component is mounted. Every
 * weight is fetched at once, so the service worker has them if the signal goes before a dialog
 * first needs one.
 */
export function useMadeFonts(get: () => MadeFonts | undefined): void {
	$effect(() => {
		const fonts = get();
		for (const id of new Set(Object.values(fonts ?? {}))) {
			const { family, displayWeight } = FONTS[id];
			void loadFont(id).then(() =>
				Promise.all(
					[400, displayWeight].map((weight) => document.fonts.load(`${weight} 1em "${family}"`))
				).catch(() => {})
			);
		}
		return madeFonts.show(fonts);
	});
}
