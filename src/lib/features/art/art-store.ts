/**
 * The art packs added on this device, in IndexedDB (a pack holding its pictures can be a few
 * MB, far past what localStorage takes). Each is stored as its file text and read back through
 * core's `readArtPack`, so a pack in another format simply isn't listed.
 */
import { artPackText, readArtPack, type ArtPack } from '#lib/core/art/art-pack.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

export const ART_DB_NAME = 'grim-games-art';

const packs = fileStore<ArtPack>({
	dbName: ART_DB_NAME,
	storeName: 'packs',
	media: 'art',
	read: (json, size) => {
		const read = readArtPack(json, size);
		return read.ok ? read.pack : undefined;
	},
	text: artPackText
});

/** Every pack on this device, by name. */
export const readPacks = packs.readAll;
/** Saves a pack, replacing one with the same id. */
export const writePack = packs.write;
export const deletePack = packs.remove;
/** The stored files themselves, for the account (features/library/media-parts.ts). */
export const artPackFiles = packs;
