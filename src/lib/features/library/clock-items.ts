/**
 * The nomination clocks on this device, as Library items (Trevor, 2026-12-22). They stay in their
 * own store (features/nomination-clock), which Theme > Board offers; the Library lists them with
 * folders and tags kept under `clock:<id>`.
 */
import type { ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import { clockKey, type LibraryItem } from './library-items.ts';

export interface ClockItem extends LibraryItem {
	kind: 'clock';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'clock:';

/** Every nomination clock in this device's Library. */
export function clockItems(): ClockItem[] {
	return nominationClocks.list.map((clock) => ({
		key: clockKey(clock.id),
		kind: 'clock',
		name: clock.name,
		haystack: foldForSearch([clock.name, clock.author ?? '', clock.about ?? ''].join(' ')),
		sub: clock.author ?? ''
	}));
}

/** The clock behind a Library key, while it is still on this device. */
export function clockAt(key: string | undefined): ClockFile | undefined {
	return key?.startsWith(PREFIX) ? nominationClocks.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Download saves: the clock as Import takes it back. */
export const clockJson = (clock: ClockFile): unknown => clock;
