/**
 * The laurel motions in the Library (Trevor, 2026-12-24: "Laurel and wreath animations should be
 * workshop items as well"), offered under Motion in the Profile; the app comes with none. A
 * player's frame carries its motion's settings, so others see it move without having added it.
 */
import { motionFile, readMotionFile } from '#lib/core/frames/index.ts';
import { LibraryFiles } from './library-files.svelte.ts';

export const MOTIONS_KEY = 'grim-games:laurel-motions:v1';

export const libraryMotions = new LibraryFiles(
	MOTIONS_KEY,
	(raw) => {
		const read = readMotionFile(raw);
		return read.ok ? read.motion : undefined;
	},
	motionFile
);
