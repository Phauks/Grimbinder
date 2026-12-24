/**
 * Collections of Workshop items as Library items (Trevor, 2026-12-18). They stay in their own
 * store (features/workshop/bundles), which Add to Collection on an item's page adds to; the Library lists
 * them with folders and tags kept under `bundle:<id>`.
 */
import { foldForSearch } from '#lib/core/text/fold.ts';
import { BUNDLE_KIND, type BundleFile } from '#lib/core/workshop/bundle-file.ts';
import { bundles, type Bundle } from '#lib/features/workshop/bundles.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { bundleKey, type LibraryItem } from './library-items.ts';

export interface BundleRow extends LibraryItem {
	kind: 'bundle';
	/** One muted line under the name: how many items it holds. */
	sub: string;
}

const PREFIX = 'bundle:';

export function bundleItems(): BundleRow[] {
	return bundles.list.map((bundle) => ({
		key: bundleKey(bundle.id),
		kind: 'bundle',
		name: bundle.name,
		haystack: foldForSearch([bundle.name, ...bundle.items.map((item) => item.name)].join(' ')),
		sub: t('workshop.itemCount', { count: bundle.items.length })
	}));
}

/** The collection behind a Library key, while it is still on this device. */
export function bundleAt(key: string | undefined): Bundle | undefined {
	return key?.startsWith(PREFIX) ? bundles.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Publish sends. */
export const bundleFile = ({ id, name, items, scripts }: Bundle): BundleFile => ({
	id,
	name,
	items,
	...(scripts ? { scripts } : {})
});

/** The file Download saves, as Add takes it back. */
export const bundleJson = (bundle: Bundle): unknown => ({
	kind: BUNDLE_KIND,
	...bundleFile(bundle)
});
