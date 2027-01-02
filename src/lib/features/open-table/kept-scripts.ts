/**
 * The scripts of imported tables, kept on this device alone: beside the table's file for as long
 * as that is here, and for as long as a room keeps the table they were opened on, so a refresh of
 * the page starts them again and a table left half way has them when its people are back (plan
 * M259). Each is the whole file it came in, so in IndexedDB; never synced, shared or published.
 */
import type { KeptScreens } from '#lib/core/tabletop-simulator/scripts/screens.ts';
import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
import { roomIdleMs } from '#lib/core/sync/slow-game.ts';
import { UNFINISHED_MS } from '#lib/core/sync/unfinished-game.ts';
import { idbStore } from '#lib/ui/idb-store.ts';

const store = idbStore('grim-games-table-scripts', 'tables');
const OPENED = 'table:';
const keyOf = (table: string) => OPENED + table;

export interface KeptScripts {
	/** The room's table they belong to. */
	table: string;
	source: ScriptSource;
	/** Someone said they may run. */
	on: boolean;
	/** When they last ran or were stopped (epoch ms). */
	at: number;
	/** What the scripts themselves keep, by GUID. */
	saved?: Record<string, string>;
	/** The screens they changed, as they left them. */
	screens?: KeptScreens;
}

/**
 * Whether they start again by themselves, as after a refresh. Once the room may have rested
 * (worker/room-rest.ts) whoever comes back to it is asked again, as they are sent every hand.
 */
export const startAgain = ({ on, at }: KeptScripts): boolean =>
	on && Date.now() - at < roomIdleMs({});

/** Runs it, or nothing where the browser keeps nothing: the table then goes without scripts. */
async function quietly<T>(run: () => Promise<T>): Promise<T | undefined> {
	try {
		return await run();
	} catch {
		return undefined;
	}
}

/** What the scripts of a table in the Library, or of one just brought in, start from. */
export type FileScripts = Pick<KeptScripts, 'source' | 'saved' | 'screens'>;
const ofFile = (id: string) => `file:${id}`;

/** Keeps them under the table's own id, on this device alone; a table without any has none. */
export const keepFileScripts = (id: string, scripts: FileScripts) =>
	quietly(() => store.run('readwrite', (files) => files.put(scripts, ofFile(id))));
export const forgetFileScripts = (id: string) =>
	quietly(() => store.run('readwrite', (files) => files.delete(ofFile(id))));
export const fileScripts = (id: string) =>
	quietly(() => store.run<FileScripts | undefined>('readonly', (files) => files.get(ofFile(id))));

export const keepScripts = (kept: KeptScripts) =>
	quietly(() => store.run('readwrite', (files) => files.put(kept, keyOf(kept.table))));
export const forgetScripts = (table: string) =>
	quietly(() => store.run('readwrite', (files) => files.delete(keyOf(table))));
export const keptScripts = (table: string) =>
	quietly(() => store.run<KeptScripts | undefined>('readonly', (files) => files.get(keyOf(table))));

/** Deletes those of tables that no room keeps any more, one at a time as each is large. */
export const dropOldScripts = () =>
	quietly(() =>
		store.run('readwrite', (files) => {
			const each = files.openCursor();
			each.onsuccess = () => {
				const file = each.result;
				if (!file) return;
				const { at } = file.value as Partial<KeptScripts>;
				const opened = String(file.key).startsWith(OPENED);
				if (opened && !(Date.now() - (at ?? 0) < UNFINISHED_MS)) file.delete();
				file.continue();
			};
			return each;
		})
	);
