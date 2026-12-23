/**
 * The nomination clocks on this device, in IndexedDB (each holds its two pictures). Each is
 * stored as its file text and read back through core's `readClockFile`, so one in another format
 * simply isn't listed.
 */
import { clockText, readClockFile, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

/** The stored files, for the clocks shown here and for the account (library/media-parts.ts). */
export const clockFiles = fileStore<ClockFile>({
	dbName: 'grim-games-clocks',
	storeName: 'clocks',
	media: 'clock',
	read: (json, size) => {
		const read = readClockFile(json, size);
		return read.ok ? read.clock : undefined;
	},
	text: clockText
});
