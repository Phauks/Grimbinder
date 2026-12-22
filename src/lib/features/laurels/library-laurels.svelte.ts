/**
 * The laurels in the Library (Trevor, 2026-12-18: "Laurels should be moved to workshop"),
 * downloaded from the Workshop or added as a file. The Profile offers them as frames; a player's
 * frame carries its wreath, so others see it without having the laurel. A laurel in another
 * format reads as none: stored data is never migrated.
 */
import { laurelFile, readLaurelFile, type LaurelFile } from '#lib/core/frames/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const LAURELS_KEY = 'grim-games:laurels:v1';

function read(): LaurelFile[] {
	const raw = readStored(LAURELS_KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((file) => {
		const got = readLaurelFile(file);
		return got.ok ? [got.laurel] : [];
	});
}

const byName = (a: LaurelFile, b: LaurelFile) => a.name.localeCompare(b.name);

class LibraryLaurels {
	list = $state.raw<LaurelFile[]>(read().sort(byName));

	get(id: string): LaurelFile | undefined {
		return this.list.find((laurel) => laurel.id === id);
	}

	/** Adds a laurel, or replaces the one with its id. */
	add(laurel: LaurelFile): void {
		this.#write([...this.list.filter((l) => l.id !== laurel.id), laurel].sort(byName));
	}

	remove(id: string): void {
		this.#write(this.list.filter((laurel) => laurel.id !== id));
	}

	/** Shows the account's laurels (library-items-sync.svelte.ts). */
	show(laurels: LaurelFile[]): void {
		this.#write([...laurels].sort(byName));
	}

	#write(next: LaurelFile[]): void {
		this.list = next;
		// Storage blocked: the laurels stay for this visit only.
		writeStored(LAURELS_KEY, next.length ? next.map(laurelFile) : undefined);
	}
}

export const libraryLaurels = new LibraryLaurels();
