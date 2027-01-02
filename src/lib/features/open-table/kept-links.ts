/**
 * Where the pictures of the table that is out were copied from, kept on the device that opened
 * it: the room has only copies, and a table saved to the Library names its pictures by their links.
 */
import type { PictureCopy } from '#lib/core/open-table/table-pictures.ts';
import { idbStore } from '#lib/ui/idb-store.ts';

export type TableLinks = Record<string, Pick<PictureCopy, 'link' | 'part'>>;

export interface KeptLinks {
	/** The room's table they belong to. */
	table: string;
	links: TableLinks;
	/** It was brought in from another app (`SavedTable.imported`). */
	imported?: true;
}

const store = idbStore('grim-games-table-links', 'tables');
/** One table is out at a time. */
const OPEN = 'open';

/** Where the browser keeps nothing, a saved table goes without its pictures. */
export const keepLinks = (kept: KeptLinks): Promise<unknown> =>
	store.run('readwrite', (links) => links.put(kept, OPEN)).catch(() => undefined);

/** The table's that is out, or that was last. */
export const openLinks = (): Promise<KeptLinks | undefined> =>
	store.run<KeptLinks | undefined>('readonly', (links) => links.get(OPEN)).catch(() => undefined);

export async function linksOf(table: string): Promise<KeptLinks | undefined> {
	const kept = await openLinks();
	return kept?.table === table ? kept : undefined;
}
