/**
 * The data packs in the Library (Trevor, 2026-12-26: "Data packs"). What the word games draw
 * from them is `word-sources.svelte.ts`, apart so the screens that only keep packs don't load
 * the app's own words.
 */
import { readDataPack, type DataPack } from '#lib/core/word-games/data-pack.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const DATA_PACKS_KEY = 'grim-games:data-packs:v1';

/** What was stored, each pack read again as a file is; anything else is dropped. */
export function parseStoredPacks(raw: unknown): DataPack[] {
	const packs: DataPack[] = [];
	for (const item of Array.isArray(raw) ? raw : []) {
		const read = readDataPack(item);
		if (read.ok && !packs.some((p) => p.id === read.pack.id)) packs.push(read.pack);
	}
	return packs;
}

class DataPacks {
	#packs = $state.raw<DataPack[]>(parseStoredPacks(readStored(DATA_PACKS_KEY)));

	/** Every pack on this device, by name. */
	get list(): readonly DataPack[] {
		return [...this.#packs].sort((a, b) => a.name.localeCompare(b.name));
	}

	get(id: string): DataPack | undefined {
		return this.#packs.find((p) => p.id === id);
	}

	#save(packs: DataPack[]): void {
		this.#packs = packs;
		// Storage blocked: the packs still work until the page reloads.
		writeStored(DATA_PACKS_KEY, packs);
	}

	/** Adds a pack, or replaces the one with its id. */
	add(pack: DataPack): void {
		this.#save([...this.#packs.filter((p) => p.id !== pack.id), pack]);
	}

	/** Shows the account's packs (library-items-sync.svelte.ts). */
	show(packs: readonly DataPack[]): void {
		this.#save([...packs]);
	}

	remove(id: string): void {
		this.#save(this.#packs.filter((p) => p.id !== id));
	}
}

export const dataPacks = new DataPacks();
