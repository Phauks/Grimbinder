/**
 * The sound packs on this device (Trevor, 2026-12-18: "Make sounds its own workshop item"): read
 * once from IndexedDB, then kept here for the moment drop-downs, the pane's Sounds and playing.
 * Use for game moments puts each sound on the moment it names (Trevor picked A, 2026-12-18).
 */
import {
	musicFor,
	packMoments,
	packMusic,
	packSoundId,
	parsePackSoundId,
	soundVariations,
	type PackSound,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';
import { DEFAULT_AMBIENCE, type AmbienceScene } from '#lib/core/sound/ambience.ts';
import { skipsSound } from '#lib/core/sound/sound-tags.ts';
import { SOUND_MOMENTS, type SoundMoment } from '#lib/core/sound/soundboard.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { deleteSoundPack, readSoundPacks, writeSoundPack } from './sound-pack-store.ts';

class SoundPacks {
	/** Every pack added on this device, by name; empty until first read. */
	packs = $state.raw<SoundPack[]>([]);
	/**
	 * The pack being tried in the demo game, from its editor: until that board closes, the
	 * moments play its sounds, and on this device, as no one else is at that table.
	 */
	trial = $state<string>();
	/**
	 * The packs of the room this device is in, loaded from it (room-packs.ts) and kept only
	 * while it is there. The Storyteller's version of a pack comes before this device's own.
	 */
	room = $state.raw<readonly SoundPack[]>([]);
	/** The sounds of the nomination clock on the board here (nomination-clock/clock-sounds.ts). */
	clock = $state.raw<SoundPack>();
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
		this.#keepMoments(pack);
	}

	/** A moment that played a recording no longer in the pack plays the pack's other for it. */
	#keepMoments(pack: SoundPack): void {
		const { momentSounds, dayAmbience, nightAmbience } = preferences.current;
		const lost = (id: string) => parsePackSoundId(id)?.pack === pack.id && !this.sound(id);
		const music = packMusic(pack);
		if (lost(dayAmbience)) preferences.update({ dayAmbience: music.day ?? DEFAULT_AMBIENCE.day });
		if (lost(nightAmbience))
			preferences.update({ nightAmbience: music.night ?? DEFAULT_AMBIENCE.night });
		const gone = SOUND_MOMENTS.filter((moment) => lost(momentSounds[moment]));
		if (!gone.length) return;
		const named = packMoments(pack);
		preferences.update({
			momentSounds: {
				...momentSounds,
				...Object.fromEntries(gone.map((moment) => [moment, named[moment] ?? 'none']))
			}
		});
	}

	async remove(id: string): Promise<void> {
		await deleteSoundPack(id);
		this.packs = this.packs.filter((p) => p.id !== id);
	}

	pack(id: string): SoundPack | undefined {
		if (this.clock?.id === id) return this.clock;
		return this.room.find((p) => p.id === id) ?? this.packs.find((p) => p.id === id);
	}

	/** The sound a `pack:` id names, while its pack is on this device. */
	sound(id: string): { pack: SoundPack; sound: PackSound } | undefined {
		const named = parsePackSoundId(id);
		const pack = named && this.pack(named.pack);
		const sound = pack?.sounds.find((s) => s.id === named?.sound);
		return pack && sound ? { pack, sound } : undefined;
	}

	/** Whether this device leaves out the sound `id` names, for one of its tags. */
	skipped(id: string): boolean {
		return skipsSound(this.sound(id)?.sound.tags, preferences.current.skippedSoundTags);
	}

	/**
	 * One of the pack's recordings of `moment`, when `id` is one of them; any other sound is
	 * itself. `roll` (0 to 1) picks which, so devices given the same one play the same.
	 */
	variation(id: string, moment: SoundMoment, roll = Math.random()): string {
		const found = this.sound(id);
		if (!found) return id;
		const all = soundVariations(found.pack, found.sound.id, moment);
		const picked = all[Math.min(all.length - 1, Math.floor(roll * all.length))];
		return packSoundId(found.pack.id, picked.id);
	}

	/**
	 * The pack's music for a scene, when `id` is some of it: each day or night plays the next
	 * one. Any other recording is itself.
	 */
	music(id: string, scene: AmbienceScene, number: number): string {
		const found = this.sound(id);
		const all = found ? musicFor(found.pack, scene) : [];
		if (!found || !all.includes(found.sound)) return id;
		return packSoundId(found.pack.id, all[(number - 1) % all.length].id);
	}

	/**
	 * Puts each of the pack's sounds on the moment it names, and its music under the day and
	 * night; the others keep theirs.
	 */
	useForMoments(pack: SoundPack): void {
		const { momentSounds, dayAmbience, nightAmbience } = preferences.current;
		const { day = dayAmbience, night = nightAmbience } = packMusic(pack);
		preferences.update({
			momentSounds: { ...momentSounds, ...packMoments(pack) },
			dayAmbience: day,
			nightAmbience: night
		});
	}
}

export const soundPacks = new SoundPacks();

// Read as soon as anything names a sound, so the drop-downs and the board know the packs.
if (typeof indexedDB !== 'undefined') void soundPacks.load();
