/**
 * The sound packs on this device (Trevor, 2026-12-18: "Make sounds its own workshop item"): read
 * once from IndexedDB, then kept here for the moment drop-downs, the pane's Sounds and playing.
 * Use for game moments puts each sound on the moment it names (Trevor picked A, 2026-12-18).
 */
import {
	packMoments,
	parsePackSoundId,
	type PackSound,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { deleteSoundPack, readSoundPacks, writeSoundPack } from './sound-pack-store.ts';

class SoundPacks {
	/** Every pack added on this device, by name; empty until first read. */
	packs = $state.raw<SoundPack[]>([]);
	#loading: Promise<void> | undefined;

	/** Reads the packs on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= readSoundPacks()
			.then((packs) => {
				this.packs = packs;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): no packs, the app's own sounds play.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	/** Adds or replaces a pack. */
	async add(pack: SoundPack): Promise<void> {
		await this.load();
		await writeSoundPack(pack);
		this.packs = [...this.packs.filter((p) => p.id !== pack.id), pack].sort((a, b) =>
			a.name.localeCompare(b.name)
		);
	}

	async remove(id: string): Promise<void> {
		await deleteSoundPack(id);
		this.packs = this.packs.filter((p) => p.id !== id);
	}

	pack(id: string): SoundPack | undefined {
		return this.packs.find((p) => p.id === id);
	}

	/** The sound a `pack:` id names, while its pack is on this device. */
	sound(id: string): { pack: SoundPack; sound: PackSound } | undefined {
		const named = parsePackSoundId(id);
		const pack = named && this.pack(named.pack);
		const sound = pack?.sounds.find((s) => s.id === named?.sound);
		return pack && sound ? { pack, sound } : undefined;
	}

	/** Puts each of the pack's sounds on the moment it names; other moments keep theirs. */
	useForMoments(pack: SoundPack): void {
		preferences.update({
			momentSounds: { ...preferences.current.momentSounds, ...packMoments(pack) }
		});
	}
}

export const soundPacks = new SoundPacks();

// Read as soon as anything names a sound, so the drop-downs and the board know the packs.
if (typeof indexedDB !== 'undefined') void soundPacks.load();
