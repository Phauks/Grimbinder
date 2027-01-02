/**
 * The tables in this device's Library (plan M254; Trevor, 2027-01-01, picked "Yes, table file"):
 * ones made here and ones brought in from Tabletop Simulator, each to open in any room.
 */
import type { SavedTable } from '#lib/core/open-table/table-file.ts';
import { keptPictures } from './kept-pictures.svelte.ts';
import { forgetFileScripts } from './kept-scripts.ts';
import { savedTableFiles } from './saved-table-store.ts';

class SavedTables {
	/** Every table on this device, by name; empty until first read. */
	list = $state.raw<SavedTable[]>([]);
	#loading: Promise<void> | undefined;

	/** Reads the tables on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= savedTableFiles
			.readAll()
			.then((tables) => {
				this.list = tables;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): no tables.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	get(id: string): SavedTable | undefined {
		return this.list.find((table) => table.id === id);
	}

	/** Adds a table, or replaces the one with its id. */
	async add(table: SavedTable): Promise<void> {
		await this.load();
		const before = this.get(table.id);
		const others = this.list.filter((t) => t.id !== table.id);
		await savedTableFiles.write(table);
		await keptPictures.settle(before, table, others);
		this.list = [...others, table].sort((a, b) => a.name.localeCompare(b.name));
	}

	async remove(id: string): Promise<void> {
		const before = this.get(id);
		await savedTableFiles.remove(id);
		await forgetFileScripts(id);
		this.list = this.list.filter((table) => table.id !== id);
		await keptPictures.settle(before, undefined, this.list);
	}
}

export const savedTables = new SavedTables();
