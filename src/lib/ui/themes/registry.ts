import { daylight } from './daylight/theme.ts';
import { grimoire } from './grimoire/theme.ts';
import type { Theme } from './types.ts';

/**
 * The app's own themes: the dark one and the light one. Every other theme is a Workshop item,
 * Midnight and Card table among them (Trevor, 2026-12-26: "Move all").
 */
export const THEMES: readonly Theme[] = [grimoire, daylight];

export const DEFAULT_THEME_ID = grimoire.id;

export function getTheme(id: string | null | undefined): Theme {
	return THEMES.find((theme) => theme.id === id) ?? grimoire;
}

/** The id a Library theme is chosen by, so it never meets one of the app's own. */
export const libraryThemeId = (fileId: string) => `library:${fileId}`;
const LIBRARY_THEME = /^library:[a-z0-9-]{1,60}$/;

/** One of the app's themes, or one from a Library, which this device may not have (any more). */
export function isThemeId(value: unknown): value is string {
	return (
		THEMES.some((theme) => theme.id === value) ||
		(typeof value === 'string' && LIBRARY_THEME.test(value))
	);
}
