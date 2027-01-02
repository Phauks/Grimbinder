/**
 * The file of an imported table that has scripts, kept on this device alone: from the import until
 * it is opened on a table, and then for as long as that table is there, so a refresh of the page
 * starts them again. Large, so in IndexedDB; never synced, shared or published.
 */
import type { Json } from '#lib/core/tabletop-simulator/save-json.ts';
import { hasScripts, type ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
import { idbStore } from '#lib/ui/idb-store.ts';

const store = idbStore('grim-games-table-scripts', 'tables');
const [IMPORTED, OPEN] = ['imported', 'open'];

export interface KeptScripts {
	/** The room's table they belong to. */
	table: string;
	source: ScriptSource;
	/** Someone said they may run. */
	on: boolean;
	/** What the scripts themselves keep, by GUID. */
	saved?: Record<string, string>;
}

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
	quietly(() => store.run('readwrite', (files) => files.put(kept, OPEN)));
export const forgetScripts = () =>
	quietly(() => store.run('readwrite', (files) => files.delete(OPEN)));
export const keptScripts = () =>
	quietly(() => store.run<KeptScripts | undefined>('readonly', (files) => files.get(OPEN)));
