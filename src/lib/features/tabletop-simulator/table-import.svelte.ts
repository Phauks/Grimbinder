/**
 * The Tabletop Simulator table being sorted into a game (`/import-table`), kept on this device as
 * it changes, so leaving the page or a refresh loses nothing. One at a time: another table asks
 * before it takes the place of one that was worked on and never made into a draft.
 */
import type { Json } from '#lib/core/tabletop-simulator/save-json.ts';
import {
	readTableFile,
	type TableFile,
	type TablePicture
} from '#lib/core/tabletop-simulator/table-file.ts';
import { layTable, type TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
import { keepImported } from '#lib/features/open-table/kept-scripts.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-import:v1';
/** Typing saves once it pauses, as a large table is a lot to write for each letter. */
const PAUSE_MS = 400;

interface Sorting {
	table: TableFile;
	/** Its pieces where they lie, for opening it on a room's table. */
	layout: TableLayout;
	/** Changed since it was opened or last made into a draft. */
	unsaved: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parse(raw: unknown): Sorting | undefined {
	if (!isObject(raw) || !isObject(raw.table) || !Array.isArray(raw.table.groups)) return undefined;
	if (!isObject(raw.layout)) return undefined;
	return raw as unknown as Sorting;
}

let sorting = $state(readParsed(KEY, parse));
/** One just imported, with the file its scripts are read from. */
type Offered = Omit<Sorting, 'unsaved'> & { json: Json };
let waiting = $state.raw<Offered>();
let opening = $state.raw<TableLayout>();
/** The one the open table took, until its loading ends. */
let loading: Sorting | undefined;
/**
 * The room it is being loaded into, and whether its pieces are there, kept for the tab, so a reload
 * of the page goes on with it.
 */
const LOADING_KEY = 'grim-games:table-loading';
/** A Steam link given to Import elsewhere, for this page to look up. */
let asked = $state<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

const marked = (code: string, out: boolean) => (out ? `${code} out` : code);
function markLoading(mark: string | undefined) {
	try {
		if (mark) sessionStorage.setItem(LOADING_KEY, mark);
		else sessionStorage.removeItem(LOADING_KEY);
	} catch {
		// Storage is blocked: a reload then ends it.
	}
}
function markedLoading(): string | null {
	try {
		return sessionStorage.getItem(LOADING_KEY);
	} catch {
		return null;
	}
}

function save() {
	clearTimeout(timer);
	timer = undefined;
	// Too large, or storage blocked: it stays for this visit only.
	writeStored(KEY, $state.snapshot(sorting));
}

function open({ table, layout, json }: Offered) {
	sorting = { table, layout, unsaved: false };
	// What was loading before a reload is no longer the table that is here.
	if (!loading) markLoading(undefined);
	waiting = undefined;
	void keepImported(json);
	save();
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
		const layout = layTable(json, table.name);
		if (!table.groups.length && !layout.pieces.length) return false;
		if (sorting?.unsaved) waiting = { table, layout, json };
		else open({ table, layout, json });
		return true;
	},
	/** Its pieces, when it has any the open table can hold. */
	get layout(): TableLayout | undefined {
		return sorting?.layout.pieces.length ? sorting.layout : undefined;
	},
	/**
	 * On its way to the open table, which takes it once the room is ready for it. One that is being
	 * loaded there already goes on as it was.
	 */
	toTable() {
		if (sorting && sorting !== loading) opening = $state.snapshot(sorting.layout) as TableLayout;
	},
	get opening(): TableLayout | undefined {
		return opening;
	},
	takeOpening(): TableLayout | undefined {
		const layout = opening;
		opening = undefined;
		return layout;
	},
	/** It is being loaded into the room with this code, where its pieces are once it is `out`. */
	loadingIn(code: string, out: boolean) {
		loading = sorting;
		markLoading(marked(code, out));
	},
	loaded() {
		loading = undefined;
		markLoading(undefined);
	},
	/**
	 * The table whose pictures a reload of the page cut short. One whose pieces weren't out yet is
	 * on its way to the table again instead.
	 */
	resume(code: string): TableLayout | undefined {
		if (loading || opening || !sorting) return undefined;
		const mark = markedLoading();
		if (mark === marked(code, false)) tableImport.toTable();
		return mark === marked(code, true)
			? ($state.snapshot(sorting.layout) as TableLayout)
			: undefined;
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
