import { getContext, setContext } from 'svelte';
import type { ThemeStyles } from '#lib/core/themes/styles.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

const LOOK = Symbol('look');

/**
 * The styles the buttons, tabs and headings here are drawn in: the app's, or a preview's own
 * (`showLook`). Called while a control is set up; read `current` in its markup.
 */
export function useLook(): { readonly current: ThemeStyles } {
	const shown = getContext<(() => ThemeStyles) | undefined>(LOOK);
	return {
		get current() {
			return shown ? shown() : preferences.styles;
		}
	};
}

/** Draws every control inside this component in another theme's styles (ThemePreview). */
export function showLook(styles: () => ThemeStyles): void {
	setContext(LOOK, styles);
}
