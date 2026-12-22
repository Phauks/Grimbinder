/**
 * The themes on this device, as Library items (Trevor, 2026-12-22). They stay in their own store
 * (ui/themes/library-themes), which Settings offers; the Library lists them with folders and
 * tags kept under `theme:<id>`.
 */
import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
import { themeKey, type LibraryItem } from './library-items.ts';

export interface ThemeItem extends LibraryItem {
	kind: 'theme';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'theme:';

/** Every theme in this device's Library. */
export function themeItems(): ThemeItem[] {
	return libraryThemes.list.map((theme) => ({
		key: themeKey(theme.id),
		kind: 'theme',
		name: theme.name,
		haystack: foldForSearch([theme.name, theme.author ?? '', theme.about ?? ''].join(' ')),
		sub: theme.author ?? ''
	}));
}

/** The theme behind a Library key, while it is still on this device. */
export function themeAt(key: string | undefined): ThemeFile | undefined {
	return key?.startsWith(PREFIX) ? libraryThemes.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Download saves: the theme as Add takes it back. */
export const themeJson = (theme: ThemeFile): unknown => theme;
