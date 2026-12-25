/**
 * The laurel motions added on this device, as Library items (Trevor, 2026-12-24). They stay in
 * their own store (features/laurels), which the Profile offers; the Library lists them with
 * folders and tags kept under `motion:<id>`.
 */
import type { MotionFile } from '#lib/core/frames/index.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
import { motionKey, type LibraryItem } from './library-items.ts';

export interface MotionItem extends LibraryItem {
	kind: 'motion';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'motion:';

/** Every laurel motion added on this device. */
export function motionItems(): MotionItem[] {
	return libraryMotions.list.map((motion) => ({
		key: motionKey(motion.id),
		kind: 'motion',
		name: motion.name,
		haystack: foldForSearch([motion.name, motion.author ?? '', motion.about ?? ''].join(' ')),
		sub: motion.author ?? ''
	}));
}

/** The laurel motion behind a Library key, while it is still on this device. */
export function motionAt(key: string | undefined): MotionFile | undefined {
	return key?.startsWith(PREFIX) ? libraryMotions.get(key.slice(PREFIX.length)) : undefined;
}
