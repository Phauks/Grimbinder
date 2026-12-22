/**
 * The sound packs added on this device, in IndexedDB (a pack holding its recordings can be a
 * few MB, far past what localStorage takes). Each is stored as its file text and read back
 * through core's `readSoundPack`, so a pack in another format simply isn't listed.
 */
import { readSoundPack, soundPackText, type SoundPack } from '#lib/core/sound/sound-pack.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

export const SOUND_DB_NAME = 'grim-games-sounds';

const packs = fileStore<SoundPack>({
	dbName: SOUND_DB_NAME,
	storeName: 'packs',
	media: 'sound',
	read: (json, size) => {
		const read = readSoundPack(json, size);
		return read.ok ? read.pack : undefined;
	},
	text: soundPackText
});

/** Every pack on this device, by name. */
export const readSoundPacks = packs.readAll;
/** Saves a pack, replacing one with the same id. */
export const writeSoundPack = packs.write;
export const deleteSoundPack = packs.remove;
/** The stored files themselves, for the account (features/library/media-parts.ts). */
export const soundPackFiles = packs;
