/**
 * The converters in this device's Library (Trevor, 2026-12-24), added from the Workshop or as a
 * file. A script's Convert offers each one that knows its characters. One in another format
 * reads as none.
 */
import { readConverterFile, type ConverterFile } from '#lib/core/converters/converter-file.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const CONVERTERS_KEY = 'grim-games:converters:library:v1';

/** A converter as stored or synced, or undefined when it isn't one. */
export function parseConverter(raw: unknown): ConverterFile | undefined {
	const read = readConverterFile(raw);
	return read.ok ? read.converter : undefined;
}

function read(): ConverterFile[] {
	const stored = readStored(CONVERTERS_KEY);
	return Array.isArray(stored) ? stored.flatMap((raw) => parseConverter(raw) ?? []) : [];
}

const byName = (a: ConverterFile, b: ConverterFile) => a.name.localeCompare(b.name);

let list = $state.raw<ConverterFile[]>(read().sort(byName));

function keep(next: readonly ConverterFile[]) {
	list = [...next].sort(byName);
	// Storage blocked: the converters stay for this visit only.
	writeStored(CONVERTERS_KEY, list.length ? list : undefined);
}

export const libraryConverters = {
	get list(): readonly ConverterFile[] {
		return list;
	},
	get(id: string): ConverterFile | undefined {
		return list.find((c) => c.id === id);
	},
	/** Adds a converter, or replaces the one with its id. */
	add(converter: ConverterFile): void {
		keep([...list.filter((c) => c.id !== converter.id), converter]);
	},
	remove(id: string): void {
		keep(list.filter((c) => c.id !== id));
	},
	/** Shows the account's converters (library-items-sync.svelte.ts). */
	show(converters: readonly ConverterFile[]): void {
		keep(converters);
	}
};
