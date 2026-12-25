/**
 * The laurels in the Library (Trevor, 2026-12-18: "Laurels should be moved to workshop"),
 * downloaded from the Workshop or added as a file. The Profile offers them as frames; a player's
 * frame carries its wreath, so others see it without having the laurel.
 */
import { laurelFile, readLaurelFile } from '#lib/core/frames/index.ts';
import { LibraryFiles } from './library-files.svelte.ts';

export const LAURELS_KEY = 'grim-games:laurels:v1';

export const libraryLaurels = new LibraryFiles(
	LAURELS_KEY,
	(raw) => {
		const read = readLaurelFile(raw);
		return read.ok ? read.laurel : undefined;
	},
	laurelFile
);
