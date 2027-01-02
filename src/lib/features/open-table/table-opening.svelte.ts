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
import {
	loadPictures,
	putTable,
	tableCopies
} from '#lib/features/tabletop-simulator/table-pictures.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { importedJson } from './kept-scripts.ts';

/** A page that is still here this long after it said it was leaving has stayed. */
const STAYED_MS = 3_000;

/**
 * How much of it is in before the time left is shown. The largest pictures come first, so a guess
 * from fewer was up to a minute too long (Deep Regrets at 40 Mbps, 2027-01-02).
 */
const SURE_FROM = 0.25;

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

interface Now {
	room: Room;
	layout: TableLayout;
	stop: AbortController;
	/** Its pieces are on the table, where they wait for their pictures. */
	out: boolean;
}

class TableOpening {
	#now = $state.raw<Now>();
	#opened = $state.raw<Opened>();
	/** How many of its pictures are finished, and how many there are. */
	done = $state(0);
	all = $state(0);
	/** The seconds the rest will take, going by those before; none while that is a guess. */
	left = $state<number>();

	/**
	 * The page is being left, which cuts off every picture still coming, and the room must not hear
	 * that those are missing. The next page goes on with them (`tableImport.resume`), and so does
	 * this one when it is still here a moment later.
	 */
	#cut(): void {
		const now = this.#now;
		if (!now) return;
		now.stop.abort();
		this.#now = undefined;
		setTimeout(() => {
			if (!this.#now) void this.open(now.layout, now.room, now.out);
		}, STAYED_MS);
	}

	/** The table on its way into this room. */
	in(code: string | undefined): TableLayout | undefined {
		return this.#now?.room.code === code ? this.#now?.layout : undefined;
	}

	/** It was put away before all its pictures came. */
	stop(): void {
		this.#now?.stop.abort();
		this.#now = undefined;
		tableImport.loaded();
	}

	/**
	 * Puts it on the table and then loads its pictures, in place of any other that still was; or
	 * only the pictures, when its pieces are `out` already.
	 */
	async open(layout: TableLayout, room: Room, out = false): Promise<void> {
		this.#now?.stop.abort();
		const { code } = room;
		const now: Now = { room, layout, stop: new AbortController(), out };
		this.#now = now;
		this.#opened = undefined;
		this.done = this.all = 0;
		this.left = undefined;
		tableImport.loadingIn(code, out);
		// iOS says only the second; a browser may cut them off before it says it.
		for (const leaving of ['beforeunload', 'pagehide'])
			addEventListener(leaving, () => this.#cut(), { signal: now.stop.signal });
		try {
			const json = await importedJson();
			const wanted = tableCopies(layout, json ? screenPictures(json) : []);
			if (this.#now !== now) return;
			this.all = wanted.length;
			now.out ||= await putTable(layout, wanted, room);
			if (this.#now !== now) return;
			if (now.out) tableImport.loadingIn(code, true);
			const from = performance.now();
			const made =
				now.out &&
				(await loadPictures(wanted, room, now.stop.signal, (count) => {
					if (this.#now !== now) return;
					this.done = count;
					const passed = (performance.now() - from) / 1000;
					const known = passed > 2 && count / wanted.length > SURE_FROM;
					this.left = known ? Math.ceil((passed * (wanted.length - count)) / count) : undefined;
				}));
			if (this.#now !== now) return;
			if (!made) {
				if (now.out) toast(t('open-table.picturesFailed'), t('open-table.picturesFailedLine'));
				else toast(t('open-table.openFailed'), t('open-table.openFailedLine'));
				return;
			}
			const { missing, screens: pictures, copies } = made;
			const { size, origin, far } = layout;
			const source = { size, origin, far, pictures, copies };
			this.#opened = { code, scripts: json && hasScripts(json) ? { ...source, json } : undefined };
			const lines = [
				missing ? t('open-table.noPictures', { count: missing }) : '',
				needsSignIn(wanted.map(({ link }) => link)) ? t('table-import.signIn') : '',
				layout.leftOut ? t('open-table.leftOut', { count: layout.leftOut }) : ''
			].filter(Boolean);
			if (lines.length) toast(t('open-table.opened'), lines.join(' '));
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
