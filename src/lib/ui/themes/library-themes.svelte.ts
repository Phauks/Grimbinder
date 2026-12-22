/**
 * The themes in this device's Library (Trevor, 2026-12-22: "Themes first, styles later"): made
 * from a person's own colours in Settings, downloaded from the Workshop or added as a file.
 * Settings offers them beside the app's own. A theme in another format reads as none.
 */
import { readThemeFile, type ThemeFile } from '#lib/core/themes/theme-file.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { getTheme, THEMES } from './registry.ts';
import { themeOfFile } from './shared-theme.ts';
import type { Theme } from './types.ts';

export const THEMES_KEY = 'grim-games:themes:library:v1';

function read(): ThemeFile[] {
	const stored = readStored(THEMES_KEY);
	if (!Array.isArray(stored)) return [];
	return stored.flatMap((raw) => {
		const got = readThemeFile(raw);
		return got.ok ? [got.theme] : [];
	});
}

const byName = (a: ThemeFile, b: ThemeFile) => a.name.localeCompare(b.name);

class LibraryThemes {
	list = $state.raw<ThemeFile[]>(read().sort(byName));
	/** The same themes, as the app draws them. */
	themes = $derived(this.list.map(themeOfFile));

	get(id: string): ThemeFile | undefined {
		return this.list.find((theme) => theme.id === id);
	}

	/** Adds a theme, or replaces the one with its id. */
	add(theme: ThemeFile): void {
		this.#write([...this.list.filter((t) => t.id !== theme.id), theme].sort(byName));
	}

	/** Takes a theme away; a device showing it goes back to the app's own. */
	remove(id: string): void {
		this.#write(this.list.filter((theme) => theme.id !== id));
	}

	/** Shows the account's themes (library-items-sync.svelte.ts). */
	show(themes: ThemeFile[]): void {
		this.#write([...themes].sort(byName));
	}

	#write(next: ThemeFile[]): void {
		this.list = next;
		// Storage blocked: the themes stay for this visit only.
		writeStored(THEMES_KEY, next.length ? next : undefined);
	}
}

export const libraryThemes = new LibraryThemes();

/** Every theme a person can pick here: the app's own, then the Library's. */
export const allThemes = (): readonly Theme[] => [...THEMES, ...libraryThemes.themes];

/** The theme `id` names, or the app's default when this device doesn't have it. */
export function themeById(id: string): Theme {
	return libraryThemes.themes.find((theme) => theme.id === id) ?? getTheme(id);
}
