/**
 * The board backgrounds added on this device, as Library items (Trevor, 2026-12-18). They stay
 * in their own store (features/board), which Theme > Background offers; the Library lists them
 * with folders and tags kept under `background:<id>`.
 */
import type { BackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { backgroundKey, type LibraryItem } from './library-items.ts';

export interface BackgroundItem extends LibraryItem {
	kind: 'background';
	/** One muted line under the name; a background's file names no author. */
	sub: string;
}

const PREFIX = 'background:';

/** Every background in this device's Library. */
export function backgroundItems(): BackgroundItem[] {
	return libraryBackgrounds.list.map((background) => ({
		key: backgroundKey(background.id),
		kind: 'background',
		name: background.name,
		haystack: foldForSearch(background.name),
		sub: ''
	}));
}

/** The background behind a Library key, while it is still on this device. */
export function backgroundAt(key: string | undefined): BackgroundFile | undefined {
	return key?.startsWith(PREFIX) ? libraryBackgrounds.get(key.slice(PREFIX.length)) : undefined;
}
