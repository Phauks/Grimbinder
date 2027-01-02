/**
 * The imported Tabletop Simulator table on its way into the room. It is kept here rather than on
 * the open table's page, so leaving that page doesn't stop it, and coming back shows how far it is
 * (Trevor, 2027-01-02: "I backed out of a loading game and into it again and it seemed to stop").
 */
import { screenPictures } from '#lib/core/tabletop-simulator/screen-pictures.ts';
import { hasScripts, type ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
import type { TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
import { needsSignIn } from '#lib/features/tabletop-simulator/sheet.ts';
import { tableImport } from '#lib/features/tabletop-simulator/table-import.svelte.ts';
import { openInRoom, tableCopies } from '#lib/features/tabletop-simulator/table-pictures.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { importedJson } from './kept-scripts.ts';

/** A page that is still here this long after it said it was leaving has stayed. */
const STAYED_MS = 3_000;

interface Room {
	code: string;
	/** The host's. */
	key: string;
}

/** A table that is out, for the page to start its scripts, when it has any. */
interface Opened {
	code: string;
	scripts: ScriptSource | undefined;
}

class TableOpening {
	#now = $state.raw<{ room: Room; layout: TableLayout; stop: AbortController }>();
	#opened = $state.raw<Opened>();
	/** How many of its pictures are finished, and how many there are. */
	done = $state(0);
	all = $state(0);

	/**
	 * The page is being left, which cuts off every picture still coming, and the table must not go
	 * out without them. The next page starts it again (`tableImport.resume`), and so does this one
	 * when it is still here a moment later.
	 */
	#cut(): void {
		const now = this.#now;
		if (!now) return;
		now.stop.abort();
		this.#now = undefined;
		setTimeout(() => {
			if (!this.#now) void this.open(now.layout, now.room);
		}, STAYED_MS);
	}

	/** The table on its way into this room. */
	in(code: string | undefined): TableLayout | undefined {
		return this.#now?.room.code === code ? this.#now?.layout : undefined;
	}

	/** Loads it, in place of any other that still was. */
	async open(layout: TableLayout, room: Room): Promise<void> {
		this.#now?.stop.abort();
		const { code } = room;
		const now = { room, layout, stop: new AbortController() };
		this.#now = now;
		this.#opened = undefined;
		this.done = this.all = 0;
		tableImport.loadingIn(code);
		// iOS says only the second; a browser may cut them off before it says it.
		for (const leaving of ['beforeunload', 'pagehide'])
			addEventListener(leaving, () => this.#cut(), { signal: now.stop.signal });
		try {
			const json = await importedJson();
			const screens = json ? screenPictures(json) : [];
			const wanted = tableCopies(layout, screens);
			if (this.#now !== now) return;
			this.all = wanted.length;
			const made = await openInRoom(layout, screens, room, now.stop.signal, (count) => {
				if (this.#now === now) this.done = count;
			});
			if (this.#now !== now) return;
			if (!made) return void toast(t('open-table.openFailed'), t('open-table.openFailedLine'));
			const { missing, screens: pictures, copies } = made;
			const { size, origin, far } = layout;
			const source = { size, origin, far, pictures, copies };
			this.#opened = { code, scripts: json && hasScripts(json) ? { ...source, json } : undefined };
			const lines = [
				missing ? t('open-table.noPictures', { count: missing }) : '',
				needsSignIn(wanted.map(({ link }) => link)) ? t('table-import.signIn') : '',
				layout.leftOut ? t('open-table.leftOut', { count: layout.leftOut }) : ''
			];
			toast(t('open-table.opened'), lines.filter(Boolean).join(' '));
		} finally {
			if (this.#now === now) {
				this.#now = undefined;
				now.stop.abort();
				tableImport.loaded();
			}
		}
	}

	/** What was opened in this room, once, for the page that starts its scripts. */
	takeOpened(code: string): Opened | undefined {
		const opened = this.#opened;
		if (opened?.code !== code) return undefined;
		this.#opened = undefined;
		return opened;
	}
}

export const tableOpening = new TableOpening();
