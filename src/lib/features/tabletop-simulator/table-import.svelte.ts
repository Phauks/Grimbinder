/**
 * The Tabletop Simulator table being sorted into a game (`/import-table`), kept on this device as
 * it changes, so leaving the page or a refresh loses nothing. One at a time: another table asks
 * before it takes the place of one that was worked on and never made into a draft.
 */
import type { TableFile, TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-import:v1';
/** Typing saves once it pauses, as a large table is a lot to write for each letter. */
const PAUSE_MS = 400;

interface Sorting {
	table: TableFile;
	/** Changed since it was opened or last made into a draft. */
	unsaved: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parse(raw: unknown): Sorting | undefined {
	if (!isObject(raw) || !isObject(raw.table) || !Array.isArray(raw.table.groups)) return undefined;
	return raw as unknown as Sorting;
}

let sorting = $state(readParsed(KEY, parse));
let waiting = $state.raw<TableFile>();
let timer: ReturnType<typeof setTimeout> | undefined;

function save() {
	clearTimeout(timer);
	timer = undefined;
	// Too large, or storage blocked: it stays for this visit only.
	writeStored(KEY, $state.snapshot(sorting));
}

function open(table: TableFile) {
	sorting = { table, unsaved: false };
	waiting = undefined;
	save();
}

export const tableImport = {
	get table(): TableFile | undefined {
		return sorting?.table;
	},
	/** A table that waits for a yes, as the one being sorted would be lost. */
	get waiting(): TableFile | undefined {
		return waiting;
	},
	offer(table: TableFile) {
		if (sorting?.unsaved) waiting = table;
		else open(table);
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
