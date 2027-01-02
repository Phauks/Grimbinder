/**
 * The tables kept on this device (plan M254), in IndexedDB. Each is stored as its file text and
 * read back through core's `readSavedTable`, so one in another format simply isn't listed.
 */
import {
	readSavedTable,
	savedTableText,
	type SavedTable
} from '#lib/core/open-table/table-file.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

/** The stored files, for the tables shown here and for the account (library/media-parts.ts). */
export const savedTableFiles = fileStore<SavedTable>({
	dbName: 'grim-games-tables',
	storeName: 'tables',
	media: 'table',
	read: (json, size) => {
		const read = readSavedTable(json, size);
		return read.ok ? read.table : undefined;
	},
	text: savedTableText
});
