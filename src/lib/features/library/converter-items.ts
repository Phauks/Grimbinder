/**
 * The converters on this device, as Library items (Trevor, 2026-12-24). They stay in their own
 * store (features/converters), which a script's Convert reads; the Library lists them with
 * folders and tags kept under `converter:<id>`.
 */
import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { converterKey, type LibraryItem } from './library-items.ts';

export interface ConverterItem extends LibraryItem {
	kind: 'converter';
	/** One muted line under the name: the two games. */
	sub: string;
}

const PREFIX = 'converter:';

/** "Clocktower to Last Orders". */
export const converterGames = ({ from, fromId, to }: ConverterFile): string =>
	t(fromId ? 'converters.gamesBoth' : 'converters.games', { from, to: to.name });

/** Every converter in this device's Library. */
export function converterItems(): ConverterItem[] {
	return libraryConverters.list.map((converter) => ({
		key: converterKey(converter.id),
		kind: 'converter',
		name: converter.name,
		haystack: foldForSearch(
			[converter.name, converter.author ?? '', converterGames(converter)].join(' ')
		),
		sub: converterGames(converter)
	}));
}

/** The converter behind a Library key, while it is still on this device. */
export function converterAt(key: string | undefined): ConverterFile | undefined {
	return key?.startsWith(PREFIX) ? libraryConverters.get(key.slice(PREFIX.length)) : undefined;
}
