/** A sound pack's page: its recordings, each played here before downloading. */
import { readSoundPack, type SoundPack } from '#lib/core/sound/sound-pack.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class SoundView implements KindView {
	sounds = $state.raw<SoundPack | undefined>();
	/** The recording playing here, by its sound's id. */
	hearing = $state<string>();
	/** Each recording's length, once its player has read it. */
	lengths = $state<Record<string, string>>({});
	#player: HTMLAudioElement | undefined;
	readonly icon = 'sound';

	label = () => t('workshop.useForMoments');
	ready = () => this.sounds?.sounds.some((s) => s.moment) === true;

	async load(id: string, hidden: boolean): Promise<void> {
		if (hidden) return;
		const read = readSoundPack((await fetchItemFile(id)).file);
		if (!read.ok) return;
		this.sounds = read.pack;
		this.#measure(read.pack);
	}

	/** Reads each recording's length, as "0:07". */
	#measure(pack: SoundPack) {
		for (const sound of pack.sounds) {
			const probe = new Audio();
			probe.preload = 'metadata';
			probe.onloadedmetadata = () => {
				if (!Number.isFinite(probe.duration)) return;
				const seconds = Math.round(probe.duration);
				this.lengths = {
					...this.lengths,
					[sound.id]: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
				};
			};
			probe.src = sound.audio;
		}
	}

	/** Plays a recording on this device alone, at its volume, or stops the one playing. */
	hear(soundId: string, audio: string) {
		this.#player?.pause();
		if (this.hearing === soundId) {
			this.hearing = undefined;
			return;
		}
		const player = new Audio(audio);
		this.#player = player;
		player.volume = preferences.current.soundVolume;
		player.onended = () => (this.hearing = undefined);
		this.hearing = soundId;
		void player.play().catch(() => (this.hearing = undefined));
	}

	close() {
		this.#player?.pause();
	}

	/**
	 * Puts each of the pack's sounds on the moment it names (Trevor picked A, 2026-12-18),
	 * downloading it first.
	 */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		if (!(await ensureAdded())) return;
		await soundPacks.load();
		const pack = soundPacks.pack((this.sounds ?? { id: '' }).id) ?? this.sounds;
		if (!pack) return;
		soundPacks.useForMoments(pack);
		toast(t('workshop.usedForMoments'));
	}
}
