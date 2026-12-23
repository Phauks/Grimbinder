/**
 * The sound packs on this device, as Library items (Trevor, 2026-12-18: "Make sounds its own
 * workshop item"). They stay in their own store (features/sound), which Settings > Sound offers;
 * the Library lists them with folders and tags kept under `sound:<id>`.
 */
import type { SoundPack } from '#lib/core/sound/sound-pack.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { soundKey, type LibraryItem } from './library-items.ts';

export interface SoundItem extends LibraryItem {
	kind: 'sound';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'sound:';

/** Every sound pack in this device's Library. */
export function soundItems(): SoundItem[] {
	return soundPacks.packs.map((pack) => ({
		key: soundKey(pack.id),
		kind: 'sound',
		name: pack.name,
		haystack: foldForSearch([pack.name, pack.author ?? '', pack.about ?? ''].join(' ')),
		sub: pack.author ?? ''
	}));
}

/** The sound pack behind a Library key, while it is still on this device. */
export function soundAt(key: string | undefined): SoundPack | undefined {
	if (!key?.startsWith(PREFIX)) return undefined;
	const id = key.slice(PREFIX.length);
	return soundPacks.packs.find((pack) => pack.id === id);
}
