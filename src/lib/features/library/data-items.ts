/**
 * The data packs on this device, as Library items (Trevor, 2026-12-26). They stay in their own
 * store (features/word-games), which the word games draw from; the Library lists them with
 * folders and tags kept under `data:<id>`.
 */
import { foldForSearch } from '#lib/core/text/fold.ts';
import type { DataPack } from '#lib/core/word-games/data-pack.ts';
import { dataPacks } from '#lib/features/word-games/data-packs.svelte.ts';
import { dataKey, type LibraryItem } from './library-items.ts';

export interface DataItem extends LibraryItem {
	kind: 'data';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'data:';

/** Every data pack in this device's Library. */
export function dataItems(): DataItem[] {
	return dataPacks.list.map((pack) => ({
		key: dataKey(pack.id),
		kind: 'data',
		name: pack.name,
		haystack: foldForSearch(
			[
				pack.name,
				pack.author ?? '',
				pack.about ?? '',
				...(pack.words ?? []).map((list) => list.name),
				...(pack.questions ?? []).map((kind) => kind.name)
			].join(' ')
		),
		sub: pack.author ?? ''
	}));
}

/** The data pack behind a Library key, while it is still on this device. */
export function dataAt(key: string | undefined): DataPack | undefined {
	return key?.startsWith(PREFIX) ? dataPacks.get(key.slice(PREFIX.length)) : undefined;
}
