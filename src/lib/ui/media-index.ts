/**
 * What this device last knew of its pictures and sounds (art packs, sound packs, backgrounds,
 * the player's picture, the QR picture), so the account can follow them without reading every
 * one each time the app opens. Each store says when one changes (`mediaChanged`); the account's
 * side (features/library/media-sync.svelte.ts) listens once someone is signed in, and one
 * changed before then is simply looked at again.
 */
import { readStored, writeStored } from './stored.ts';

/** One picture or sound file as the account's document for it; `ref` is `<store>:<its id>`. */
export interface MediaItem {
	ref: string;
	type: string;
	/** Short text, kept in the document itself. */
	text?: string;
	/** The SHA-256 of anything longer, which is a file of its own (account-files.ts). */
	file?: string;
	size?: number;
}

interface Entry {
	item: MediaItem;
	/** The account's, still to be fetched: what this device holds under `ref` is older. */
	waiting?: true;
}

const KEY = 'grim-games:media-index:v1';

let entries: Record<string, Entry> | undefined;
function all(): Record<string, Entry> {
	const raw = readStored(KEY);
	return (entries ??=
		typeof raw === 'object' && raw !== null ? (raw as Record<string, Entry>) : {});
}
// Storage blocked: it lasts until the app closes, and is worked out again next time.
const keep = () => void writeStored(KEY, all());

export const mediaIndex = {
	refs: (): string[] => Object.keys(all()),
	items: (): MediaItem[] => Object.values(all()).map((entry) => entry.item),
	get: (ref: string): MediaItem | undefined => all()[ref]?.item,
	waiting: (ref: string): boolean => all()[ref]?.waiting === true,
	set(item: MediaItem, waiting = false): void {
		all()[item.ref] = { item, ...(waiting ? { waiting } : {}) };
		keep();
	},
	drop(ref: string): void {
		if (!(ref in all())) return;
		delete all()[ref];
		keep();
	}
};

const listeners = new Set<(ref: string) => void>();
/** Refs being written for the account, whose changes aren't this device's own. */
const quiet = new Set<string>();

/** Something was added, replaced or removed here. */
export function mediaChanged(ref: string): void {
	if (quiet.has(ref)) return;
	mediaIndex.drop(ref);
	for (const listener of listeners) listener(ref);
}

export function onMediaChanged(listener: (ref: string) => void): void {
	listeners.add(listener);
}

/** Runs a write that shows what the account holds, so it isn't sent back as a change. */
export async function mediaQuietly<T>(ref: string, write: () => Promise<T>): Promise<T> {
	quiet.add(ref);
	try {
		return await write();
	} finally {
		quiet.delete(ref);
	}
}
