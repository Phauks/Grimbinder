/**
 * The character art packs added on this device, as Library items (Trevor, 2026-12-17: art
 * packs "separate from games"). They stay in their own store (features/art), which Settings'
 * Character art reads; the Library lists them with folders and tags kept under `art:<id>`.
 */
import { artPackFile, type ArtPack } from '#lib/core/art/art-pack.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { artKey, type LibraryItem } from './library-items.ts';

export interface ArtItem extends LibraryItem {
	kind: 'art';
	/** One muted line under the name: how many characters it has pictures for. */
	sub: string;
	pack: ArtPack;
}

/** Every pack added on this device. */
export function artItems(): ArtItem[] {
	return characterArt.packs.map((pack) => ({
		key: artKey(pack.id),
		kind: 'art',
		name: pack.name,
		haystack: foldForSearch([pack.name, pack.author ?? '', pack.about ?? ''].join(' ')),
		sub: t('library.characterCount', { count: Object.keys(pack.pictures).length }),
		pack
	}));
}

/** The pack behind a Library key, while it is still on this device. */
export function artAt(key: string | undefined): ArtPack | undefined {
	return key?.startsWith('art:') ? characterArt.pack(key.slice(4)) : undefined;
}

/** The file Download saves: the pack as Add takes it back. */
export const artJson = (pack: ArtPack): unknown => artPackFile(pack);
