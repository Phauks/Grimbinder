/**
 * The Workshop's converters that know a script's characters, for a Library that has none
 * (Trevor, 2026-12-28: one "Convert and play" that adds the converter).
 */
import { wayFor } from '#lib/core/converters/convert-script.ts';
import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
import { fetchItemFile } from '#lib/features/workshop/workshop-api.ts';
import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
import { parseConverter } from './library-converters.svelte.ts';

export interface SharedConverter {
	/** Its Workshop item, to add it by. */
	item: string;
	converter: ConverterFile;
}

/** The most downloaded converters read: each is a file of its own to fetch. */
const MOST = 8;

/** Most downloaded first; throws when the Workshop, or every file, couldn't be read. */
export async function workshopConverters(json: readonly unknown[]): Promise<SharedConverter[]> {
	await workshopList.load();
	if (workshopList.status === 'failed') throw new Error(workshopList.error);
	const read = await Promise.allSettled(
		workshopList.items
			.filter((item) => item.kind === 'converter')
			.sort((a, b) => b.downloads - a.downloads)
			.slice(0, MOST)
			.map(async ({ id }) => ({
				item: id,
				converter: parseConverter((await fetchItemFile(id)).file)
			}))
	);
	const failed = read.filter((r) => r.status === 'rejected');
	if (failed.length > 0 && failed.length === read.length) throw failed[0].reason;
	return read.flatMap((r) => {
		if (r.status === 'rejected') return [];
		const { item, converter } = r.value;
		return converter && wayFor(converter, json) ? [{ item, converter }] : [];
	});
}
