/**
 * The laurels added on this device, as Library items (Trevor, 2026-12-18: "Laurels should be
 * moved to workshop"). They stay in their own store (features/laurels), which the Profile
 * offers; the Library lists them with folders and tags kept under `laurel:<id>`.
 */
import { laurelFile, type LaurelFile } from '#lib/core/frames/index.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import { laurelKey, type LibraryItem } from './library-items.ts';

export interface LaurelItem extends LibraryItem {
	kind: 'laurel';
	/** One muted line under the name: its author. */
	sub: string;
	laurel: LaurelFile;
}

const PREFIX = 'laurel:';

/** Every laurel added on this device. */
export function laurelItems(): LaurelItem[] {
	return libraryLaurels.list.map((laurel) => ({
		key: laurelKey(laurel.id),
		kind: 'laurel',
		name: laurel.name,
		haystack: foldForSearch([laurel.name, laurel.author ?? '', laurel.about ?? ''].join(' ')),
		sub: laurel.author ?? '',
		laurel
	}));
}

/** The laurel behind a Library key, while it is still on this device. */
export function laurelAt(key: string | undefined): LaurelFile | undefined {
	return key?.startsWith(PREFIX) ? libraryLaurels.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Download saves: the laurel as Add takes it back. */
export const laurelJson = (laurel: LaurelFile): unknown => laurelFile(laurel);
