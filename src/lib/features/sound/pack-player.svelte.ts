import { SvelteMap } from 'svelte/reactivity';
import type { PackSound } from '#lib/core/sound/sound-pack.ts';
import { dataUrlBlob } from '#lib/ui/data-url.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

/**
 * Plays a pack's recordings on this device alone and reads how long each is, on its Workshop
 * page and in the pack editor.
 */
export class PackPlayer {
	/** The recording playing here, by its sound's id. */
	hearing = $state<string>();
	/** Each recording's length in seconds, by its `data:` address, once read. */
	readonly lengths = new SvelteMap<string, number>();
	#player: HTMLAudioElement | undefined;

	/** Reads the length of each recording not read yet. */
	measure(sounds: readonly PackSound[]): void {
		for (const { audio } of sounds) {
			if (this.lengths.has(audio)) continue;
			const probe = new Audio();
			const file = URL.createObjectURL(dataUrlBlob(audio));
			probe.preload = 'metadata';
			probe.onerror = () => URL.revokeObjectURL(file);
			probe.onloadedmetadata = () => {
				URL.revokeObjectURL(file);
				if (Number.isFinite(probe.duration)) this.lengths.set(audio, probe.duration);
			};
			probe.src = file;
		}
	}

	/** The longest of these recordings, as "1.8 s" or "2:04"; undefined until read. */
	length(sounds: readonly PackSound[]): string | undefined {
		const longest = Math.max(0, ...sounds.map((sound) => this.lengths.get(sound.audio) ?? 0));
		return longest > 0 ? lengthText(longest) : undefined;
	}

	/** Plays a recording at the device's volume, or stops it when it is the one playing. */
	hear({ id, audio }: PackSound): void {
		const stopping = this.hearing === id;
		this.stop();
		if (stopping) return;
		// As a file of its own: the app's Content Security Policy plays no `data:` address.
		const file = URL.createObjectURL(dataUrlBlob(audio));
		const player = new Audio(file);
		this.#player = player;
		player.volume = preferences.current.soundVolume;
		const ended = () => {
			URL.revokeObjectURL(file);
			if (this.#player === player) this.hearing = undefined;
		};
		player.onended = ended;
		this.hearing = id;
		void player.play().catch(ended);
	}

	stop(): void {
		this.#player?.pause();
		this.hearing = undefined;
	}
}

/** Seconds as "1.8 s", or "2:04" from a minute on. */
export function lengthText(seconds: number): string {
	if (seconds < 59.95) return `${Math.max(seconds, 0.1).toFixed(1)} s`;
	const whole = Math.round(seconds);
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
