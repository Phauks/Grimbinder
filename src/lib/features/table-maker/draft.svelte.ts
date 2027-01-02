/** The table on the Game designer (plan M254), kept on this device until Save puts it in the Library. */
import { MAX_TABLE_NAME } from '#lib/core/open-table/loaded.ts';
import { EMPTY_TABLE } from '#lib/core/open-table/table-draft.ts';
import {
	readSavedTable,
	savedTableText,
	TABLE_FORMAT,
	type SavedTable,
	type TableContents
} from '#lib/core/open-table/table-file.ts';
import { TABLE_KIND } from '#lib/core/open-table/table-kind.ts';
import { FileDraft } from '#lib/features/layer-builder/file-draft.svelte.ts';
import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
import { openLinks } from '#lib/features/open-table/kept-links.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { MakerTable } from './maker-table.svelte.ts';

export const makerTable = new MakerTable();

export const tableDraft = new FileDraft<SavedTable, TableContents>({
	database: 'grim-games-table-maker',
	library: savedTables,
	maxName: MAX_TABLE_NAME,
	unnamed: () => t('table-maker.unnamed'),
	start: EMPTY_TABLE,
	now: makerTable.contents,
	show: (content) => makerTable.show(content),
	contentOf({ kind: _kind, format: _format, id: _id, name: _name, ...contents }) {
		void [_kind, _format, _id, _name];
		return contents;
	},
	fileOf(head, contents) {
		const file = { kind: TABLE_KIND, format: TABLE_FORMAT, ...head, ...contents } as const;
		const read = readSavedTable(file, savedTableText(file).length);
		if (!read.ok) throw new Error(read.problem);
		return read.table;
	},
	ready: () => makerTable.now.pieces.length > 0
});

let loading: Promise<void> | undefined;
/** Reads what this device kept, once, and clears away pictures nothing uses any more. */
export const loadDraft = (): Promise<void> =>
	(loading ??= tableDraft.load().then(async () => {
		const out = await openLinks();
		const texts = [JSON.stringify(makerTable.contents()), JSON.stringify(out ?? {})];
		await keptPictures.clearUp(texts).catch(() => undefined);
	}));

/** A name for a new card, which its copies share and no other card of the table has. */
export const newRef = (): string => crypto.randomUUID().slice(0, 8);
