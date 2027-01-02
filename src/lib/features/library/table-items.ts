/**
 * The tables on this device, as Library items (plan M254). They stay in their own store
 * (features/open-table), which a room opens them from; the Library lists them with folders and
 * tags kept under `table:<id>`.
 */
import type { SavedTable } from '#lib/core/open-table/table-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { tableKey, type LibraryItem } from './library-items.ts';

export interface TableItem extends LibraryItem {
	kind: 'table';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'table:';

/** Every table in this device's Library. */
export function tableItems(): TableItem[] {
	return savedTables.list.map((table) => ({
		key: tableKey(table.id),
		kind: 'table',
		name: table.name,
		haystack: foldForSearch([table.name, table.author ?? '', table.about ?? ''].join(' ')),
		sub: table.author ?? ''
	}));
}

/** The table behind a Library key, while it is still on this device. */
export function tableAt(key: string | undefined): SavedTable | undefined {
	return key?.startsWith(PREFIX) ? savedTables.get(key.slice(PREFIX.length)) : undefined;
}
