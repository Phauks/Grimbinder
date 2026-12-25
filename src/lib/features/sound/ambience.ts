import { ambienceMix, ambienceUrl, loopOffset } from '#lib/core/sound/ambience.ts';
import { keepOffline } from '#lib/features/offline/keep-offline.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { recording } from './recording.ts';
import { soundPacks } from './sound-packs.svelte.ts';
import { audio, claimSpeaker, unlockOnFirstTap } from './sound.ts';

/**
 * Plays day and night sound (plan U3, Trevor 2026-10-26): the recording the Storyteller chose
 * for the scene, looped (`#lib/core/sound/ambience.ts`). Never on the Storyteller's own device
 * (Trevor, 2026-10-30): the public table names it (`PublicSound`), and the Public Town tablet
 * and players' phones play it. One plays at a time; a new scene or a new choice fades in over
 * the old one. A recording is fetched when first played, so a device that never plays one
 * never downloads one; a missing one is left out.
 */

/** Seconds a recording takes to fade in or out. */
const FADE = 3;

interface Playing {
	id: string;
	gain: GainNode;
	source?: AudioBufferSourceNode;
}

/** Where a scene's sound is: a recording's file, or a sound pack's music while it is here. */
function urlOf(id: string): string | undefined {
	const mix = ambienceMix(id);
	return mix ? ambienceUrl(mix) : soundPacks.sound(id)?.sound.audio;
}

/** The level day and night sound previews at, under the device's volume. */
function busLevel(): number {
	return preferences.current.ambienceLevel * preferences.current.soundVolume;
}

/** A recording and the Storyteller's level for it, as the public table sends them. */
export interface AmbienceCue {
	id: string;
	level: number;
}

class Ambience {
	#bus: GainNode | undefined;
	#playing: Playing | undefined;
	#kept = new Set<string>();
	#paused = false;
	#cue: AmbienceCue | undefined;

	/**
	 * Holds day and night sound silent until resumed, from the soundboard's Pause. A looped
	 * recording has no place to keep, so it fades out and back in.
	 */
	setPaused(paused: boolean): void {
		if (this.#paused === paused) return;
		this.#paused = paused;
		this.follow(this.#cue);
	}

	/** Follows a change of this device's Volume at once, not at the next copy of the table. */
	refresh(): void {
		if (this.#cue) this.follow(this.#cue);
	}

	/**
	 * Plays the recording the Storyteller's game names, at their level under this device's
	 * volume, fading out the one before; undefined stops it.
	 */
	follow(cue: AmbienceCue | undefined): void {
		this.#cue = cue;
		// Nothing for a device that leaves out day and night sound, or this recording's tags.
		const wanted = preferences.current.deviceAmbience && cue && !soundPacks.skipped(cue.id);
		const url = wanted ? urlOf(cue.id) : undefined;
		const level = this.#paused || !cue ? 0 : cue.level * preferences.current.soundVolume;
		if (this.#playing && (this.#playing.id !== cue?.id || !url)) this.#fadeOut(this.#playing);
		if (!cue || !url) return;
		const ctx = audio();
		if (!ctx) return;
		// A phone or the town may get it before any tap, as after a reload.
		if (ctx.state === 'suspended') unlockOnFirstTap();
		this.#keepOffline(url);
		if (!this.#bus) {
			this.#bus = ctx.createGain();
			this.#bus.connect(ctx.destination);
		}
		this.#bus.gain.setTargetAtTime(level, ctx.currentTime, 0.1);
		if (this.#playing?.id !== cue.id) this.#start(ctx, this.#bus, cue.id, url);
	}

	/** Stores the recording, so it plays again later on with no signal. */
	#keepOffline(url: string): void {
		if (this.#kept.has(url) || url.startsWith('data:')) return;
		this.#kept.add(url);
		keepOffline([url]);
	}

	#start(ctx: AudioContext, bus: GainNode, id: string, url: string): void {
		claimSpeaker();
		const gain = ctx.createGain();
		gain.connect(bus);
		const playing: Playing = { id, gain };
		this.#playing = playing;
		gain.gain.setValueAtTime(0, ctx.currentTime);
		gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE);
		void recording(ctx, url).then((data) => {
			if (!data || this.#playing !== playing) return;
			const source = ctx.createBufferSource();
			source.buffer = data;
			source.loop = true;
			source.connect(gain);
			// From where the wall clock says, so phones playing it together play the same point.
			source.start(0, loopOffset(Date.now(), data.duration));
			playing.source = source;
		});
	}

	#fadeOut(playing: Playing): void {
		if (this.#playing === playing) this.#playing = undefined;
		const ctx = audio();
		if (!ctx) return;
		playing.gain.gain.cancelScheduledValues(ctx.currentTime);
		playing.gain.gain.setValueAtTime(playing.gain.gain.value, ctx.currentTime);
		playing.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE);
		setTimeout(() => {
			playing.source?.stop();
			playing.gain.disconnect();
		}, FADE * 1000);
	}
}

export const ambience = new Ambience();

let preview: { source: AudioBufferSourceNode; gain: GainNode } | undefined;

/**
 * Plays a few seconds of a recording, as chosen in Settings, so a storyteller hears what they
 * picked. Cuts off the one before.
 */
export async function previewAmbience(id: string): Promise<void> {
	stopPreview();
	const url = urlOf(id);
	const ctx = audio();
	if (!url || !ctx) return;
	claimSpeaker();
	if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
	const data = await recording(ctx, url);
	if (!data) return;
	stopPreview();
	const source = ctx.createBufferSource();
	const gain = ctx.createGain();
	source.buffer = data;
	const level = busLevel();
	const length = Math.min(6, data.duration);
	gain.gain.setValueAtTime(0, ctx.currentTime);
	gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.5);
	gain.gain.setValueAtTime(level, ctx.currentTime + length - 1);
	gain.gain.linearRampToValueAtTime(0, ctx.currentTime + length);
	source.connect(gain).connect(ctx.destination);
	source.start(0, Math.random() * Math.max(0, data.duration - length));
	source.stop(ctx.currentTime + length);
	preview = { source, gain };
}

/** Stops a preview still playing. */
function stopPreview(): void {
	if (!preview) return;
	try {
		preview.source.stop();
	} catch {
		// Already stopped.
	}
	preview.gain.disconnect();
	preview = undefined;
}
