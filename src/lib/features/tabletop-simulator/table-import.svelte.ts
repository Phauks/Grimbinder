/**
 * The Tabletop Simulator table being sorted into a game (`/import-table`), kept on this device as
 * it changes, so leaving the page or a refresh loses nothing. One at a time: another table asks
 * before it takes the place of one that was worked on and never made into a draft.
 */
import { rulebooksIn } from '#lib/core/tabletop-simulator/rulebooks.ts';
import type { Json } from '#lib/core/tabletop-simulator/save-json.ts';
import {
	readTableFile,
	type TableFile,
	type TablePicture
} from '#lib/core/tabletop-simulator/table-file.ts';
import { layTable, type TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
import { MAX_TABLE_NAME, readWords } from '#lib/core/open-table/loaded.ts';
import { readSavedTable, TABLE_FORMAT, type SavedTable } from '#lib/core/open-table/table-file.ts';
import { TABLE_KIND } from '#lib/core/open-table/table-kind.ts';
import { hasScripts } from '#lib/core/tabletop-simulator/scripts/source.ts';
import { forgetFileScripts, keepFileScripts } from '#lib/features/open-table/kept-scripts.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-import:v1';
/** Typing saves once it pauses, as a large table is a lot to write for each letter. */
const PAUSE_MS = 400;

interface Sorting {
	/** Its id once it is a table of ours, in the Library or on a room's table. */
	id: string;
	table: TableFile;
	/** Its pieces where they lie, for opening it on a room's table. */
	layout: TableLayout;
	/** Changed since it was opened or last made into a draft. */
	unsaved: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parse(raw: unknown): Sorting | undefined {
	if (!isObject(raw) || !isObject(raw.table) || !Array.isArray(raw.table.groups)) return undefined;
	if (!isObject(raw.layout) || typeof raw.id !== 'string') return undefined;
	return raw as unknown as Sorting;
}

let sorting = $state(readParsed(KEY, parse));
/** One just imported, with the file its scripts are read from. */
type Offered = Omit<Sorting, 'unsaved' | 'id'> & { json: Json };
let waiting = $state.raw<Offered>();
/** A Steam link given to Import elsewhere, for this page to look up. */
let asked = $state<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function save() {
	clearTimeout(timer);
	timer = undefined;
	// Too large, or storage blocked: it stays for this visit only.
	writeStored(KEY, $state.snapshot(sorting));
}

function open({ table, layout, json }: Offered) {
	const before = sorting?.id;
	const id = `table-${crypto.randomUUID()}`;
	sorting = { id, table, layout, unsaved: false };
	waiting = undefined;
	void keepFor(id, { table, layout, json }, before);
	save();
}

/** Keeps its scripts, and lets go of those of the one before unless that is in the Library. */
async function keepFor(id: string, { layout, json }: Offered, before: string | undefined) {
	const { size, origin, far } = layout;
	if (hasScripts(json)) await keepFileScripts(id, { source: { json, size, origin, far } });
	await savedTables.load();
	if (before && !savedTables.get(before)) await forgetFileScripts(before);
}

export const tableImport = {
	get table(): TableFile | undefined {
		return sorting?.table;
	},
	/** A table that waits for a yes, as the one being sorted would be lost. */
	get waiting(): TableFile | undefined {
		return waiting?.table;
	},
	/** Takes the table in this JSON; false when there is nothing in it to bring in. */
	offer(file: unknown): boolean {
		const table = readTableFile(file);
		if (!table) return false;
		const json = file as Json;
		const layout = { ...layTable(json, table.name), books: rulebooksIn(json) };
		if (!table.groups.length && !layout.pieces.length) return false;
		if (sorting?.unsaved) waiting = { table, layout, json };
		else open({ table, layout, json });
		return true;
	},
	/** Its pieces, when it has any the open table can hold. */
	get layout(): TableLayout | undefined {
		return sorting?.layout.pieces.length ? sorting.layout : undefined;
	},
	/** It as a table of ours, for the Library or a room; nothing when it has no pieces. */
	saved(): SavedTable | undefined {
		if (!sorting) return undefined;
		const { id, layout } = $state.snapshot(sorting) as Sorting;
		const read = readSavedTable({
			kind: TABLE_KIND,
			format: TABLE_FORMAT,
			id,
			name: readWords(layout.name, MAX_TABLE_NAME) || t('table-import.unnamed'),
			size: layout.size,
			pieces: layout.pieces,
			seating: layout.seating,
			books: layout.books,
			imported: true
		});
		return read.ok ? read.table : undefined;
	},
	/** Whether it is in the Library already. */
	get kept(): boolean {
		return !!sorting && !!savedTables.get(sorting.id);
	},
	/** Looks a Steam link up on the page, which its caller opens. */
	ask(link: string) {
		asked = link;
	},
	get asked(): string | undefined {
		return asked;
	},
	takeAsked(): string | undefined {
		const link = asked;
		asked = undefined;
		return link;
	},
	answer(replace: boolean) {
		if (replace && waiting) open(waiting);
		waiting = undefined;
	},
	change(pictures: readonly TablePicture[], to: Partial<TablePicture>) {
		if (!sorting) return;
		for (const picture of pictures) Object.assign(picture, to);
		sorting.unsaved = true;
		clearTimeout(timer);
		timer = setTimeout(save, PAUSE_MS);
	},
	/** It is a draft in the Game designer now. */
	made() {
		if (sorting) sorting.unsaved = false;
		save();
	},
	/** Writes what is still waiting to be written, as the page closes. */
	flush() {
		if (timer) save();
	}
};
