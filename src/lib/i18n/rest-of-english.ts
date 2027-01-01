import type { Catalog } from '#lib/i18n/catalog.ts';
import { addAllEnglish } from '#lib/i18n/english.ts';

/**
 * Every area's messages, each in a file of its own in the built app. In one file, a single changed
 * word sent all of them again with the next update (0.15 MB, 2026-12-31).
 */
const areas = import.meta.glob<Record<string, Catalog>>('./messages/en/*.ts');

/** Loads all the wording, for a key no module here names (locale.svelte.ts). */
export async function loadRestOfEnglish(): Promise<void> {
	const loaded = await Promise.all(Object.values(areas).map((load) => load()));
	addAllEnglish(Object.assign({}, ...loaded.flatMap((area) => Object.values(area))) as Catalog);
}
