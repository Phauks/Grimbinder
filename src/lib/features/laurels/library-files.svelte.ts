/**
 * Files of one looks kind kept on this device by id, sorted by name: laurels, and the motions
 * they move with. One in another format reads as none: stored data is never migrated.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

export class LibraryFiles<T extends { id: string; name: string }> {
	readonly #key: string;
	readonly #write: (file: T) => unknown;
	list = $state.raw<T[]>([]);

	/** `read` gives a stored file back, or undefined for one that doesn't read. */
	constructor(key: string, read: (raw: unknown) => T | undefined, write: (file: T) => unknown) {
		this.#key = key;
		this.#write = write;
		const raw = readStored(key);
		this.list = Array.isArray(raw)
			? raw.flatMap((file) => read(file) ?? []).sort((a, b) => a.name.localeCompare(b.name))
			: [];
	}

	get(id: string): T | undefined {
		return this.list.find((file) => file.id === id);
	}

	/** Adds a file, or replaces the one with its id. */
	add(file: T): void {
		this.show([...this.list.filter((f) => f.id !== file.id), file]);
	}

	remove(id: string): void {
		this.show(this.list.filter((file) => file.id !== id));
	}

	/** Keeps exactly `files`, as the account's list arriving does (library-items-sync.svelte.ts). */
	show(files: readonly T[]): void {
		this.list = [...files].sort((a, b) => a.name.localeCompare(b.name));
		// Storage blocked: they stay for this visit only.
		writeStored(this.#key, this.list.length ? this.list.map(this.#write) : undefined);
	}
}
