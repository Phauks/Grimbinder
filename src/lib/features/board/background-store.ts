/**
 * The Library's backgrounds, in IndexedDB (one made of layers may hold pictures). Each is stored
 * as its file text and read back through core's `readBackgroundFile`, so one in another format
 * simply isn't listed.
 */
import { readBackgroundFile, type BackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

/** The stored files, for the ones offered here and for the account (library/media-parts.ts). */
export const backgroundFiles = fileStore<BackgroundFile>({
	dbName: 'grim-games-library-backgrounds',
	storeName: 'backgrounds',
	media: 'scene',
	read: (json) => {
		const read = readBackgroundFile(json);
		return read.ok ? read.file : undefined;
	},
	text: (file) => JSON.stringify(file)
});
