/**
 * The file of an imported table that has scripts, kept on this device alone: from the import until
 * it is opened on a table, and then for as long as a room keeps that table, so a refresh of the page
 * starts them again and a table left half way has them when its people are back (plan M259). Large,
 * so in IndexedDB; never synced, shared or published.
 */
import type { Json } from '#lib/core/tabletop-simulator/save-json.ts';
import type { KeptScreens } from '#lib/core/tabletop-simulator/scripts/screens.ts';
import { hasScripts, type ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
import { roomIdleMs } from '#lib/core/sync/slow-game.ts';
import { UNFINISHED_MS } from '#lib/core/sync/unfinished-game.ts';
import { idbStore } from '#lib/ui/idb-store.ts';

const store = idbStore('grim-games-table-scripts', 'tables');
const IMPORTED = 'imported';
const keyOf = (table: string) => `table:${table}`;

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

/** Keeps the file being imported, when it has scripts; one with none takes its place too. */
export const keepImported = (json: Json) =>
	quietly<unknown>(() =>
		hasScripts(json)
			? store.run('readwrite', (files) => files.put(json, IMPORTED))
			: store.run('readwrite', (files) => files.delete(IMPORTED))
	);
/** Whether the file being imported has scripts, without reading it. */
export const importedHasScripts = async () =>
	(await quietly(() => store.run('readonly', (files) => files.getKey(IMPORTED)))) !== undefined;
export const importedJson = () =>
	quietly(() => store.run<Json | undefined>('readonly', (files) => files.get(IMPORTED)));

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
				if (file.key !== IMPORTED && !(Date.now() - (at ?? 0) < UNFINISHED_MS)) file.delete();
				file.continue();
			};
			return each;
		})
	);
