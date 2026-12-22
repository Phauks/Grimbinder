import { untrack } from 'svelte';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
import { ambienceMix } from '#lib/core/sound/ambience.ts';
import {
	hearsAmbience,
	hearsSound,
	isGameSound,
	type SoundListener
} from '#lib/core/sound/soundboard.ts';
import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
import {
	parsePublicSound,
	type PublicSound,
	type TownSoundCommand
} from '#lib/core/sync/room-sound.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { ambience } from './ambience.ts';
import { hearGameSound, soundboard } from './soundboard.svelte.ts';
import { storytellerSounds } from './storyteller-sounds.svelte.ts';
import { audio, unlockOnFirstTap } from './sound.ts';

/**
 * The Storyteller's sounds never play on the Storyteller's own device (Trevor, 2026-10-30: "Do
 * not play audio from storytellers device ... it identifies where a storyteller is in a room.
 * Only play remote on other devices"). The board names them, and the Public Town tablet and
 * players' phones play them, as Play on chooses (`SoundOutput`).
 */

/**
 * What the room's devices play for the board's game now: the day or night recording, unless
 * the soundboard is paused, and the sound the day timer ends with. Read in an effect, so the
 * public table follows Settings > Sound.
 */
export function gameSound(phase: PlayersPhase | undefined): PublicSound {
	const prefs = preferences.current;
	const scene =
		phase?.kind === 'night'
			? 'night'
			: phase?.kind === 'day' || phase?.kind === 'town'
				? 'day'
				: undefined;
	const mix =
		scene && prefs.ambienceOn && !soundboard.paused
			? ambienceMix(scene === 'night' ? prefs.nightAmbience : prefs.dayAmbience)
			: undefined;
	return {
		on: prefs.soundOutput,
		...(mix ? { ambience: { id: mix.id, level: prefs.ambienceLevel } } : {}),
		...(prefs.momentSounds.timeUp !== 'none' ? { timerSound: prefs.momentSounds.timeUp } : {})
	};
}

/**
 * A Public Town tablet's or a player's phone's side: plays the soundboard commands the room
 * passes on (plan U10), the day or night recording the public table names, and the timer's
 * sound when the Storyteller's day timer runs out. A browser plays nothing until the page is
 * tapped, so the first sound that arrives before a tap asks for one, once.
 */
export class RoomSounds {
	readonly #listener: SoundListener;
	#asked = false;
	/** The running timer the bell is set for, so a copy of the same one doesn't move it. */
	#bellFor: string | undefined;
	#bell: ReturnType<typeof setTimeout> | undefined;
	readonly #stopFollowingVolume: () => void;

	constructor(listener: SoundListener) {
		this.#listener = listener;
		unlockOnFirstTap();
		// This device's Volume changes what plays now, not at the next copy.
		this.#stopFollowingVolume = $effect.root(() => {
			$effect(() => {
				void preferences.current.soundVolume;
				untrack(() => {
					ambience.refresh();
					soundboard.applyVolume();
				});
			});
		});
	}

	/** The table last followed, to play once the player says yes. */
	#table: PublicGameState | undefined;

	/**
	 * A player's phone plays the Storyteller's sounds only once its player said yes (Trevor,
	 * 2026-11-14); the Public Town tablet is the table's speaker and always plays them.
	 */
	#allowed(): boolean {
		return this.#listener !== 'phones' || storytellerSounds.on;
	}

	/** A sound the Storyteller played or stopped. */
	hear(command: TownSoundCommand): void {
		if (!this.#allowed()) return;
		if (command.command === 'play') this.#askForTap();
		soundboard.fromStoryteller(command);
	}

	/** Follows the public table as each copy arrives; undefined when there is none. */
	follow(table: PublicGameState | undefined): void {
		// Asked on joining (Trevor, 2026-11-14, B), once per device; the answer plays the table.
		if (this.#listener === 'phones' && !this.#table && table)
			storytellerSounds.ask(() => this.follow(this.#table));
		this.#table = table;
		const sound = parsePublicSound(table?.sound);
		const heard = !!sound && this.#allowed() && hearsSound(sound.on, this.#listener);
		const cue =
			sound && this.#allowed() && hearsAmbience(sound.on, this.#listener)
				? sound.ambience
				: undefined;
		if (cue) this.#askForTap();
		ambience.follow(cue);
		this.#setBell(heard ? dayTimers.parsePublicTimer(table?.timer) : undefined, sound?.timerSound);
	}

	/** Leaving the room: everything it started stops. */
	stop(): void {
		this.#stopFollowingVolume();
		if (this.#listener === 'phones') storytellerSounds.forget();
		this.#table = undefined;
		ambience.follow(undefined);
		soundboard.fromStoryteller({ command: 'stop' });
		this.#setBell(undefined, undefined);
	}

	/** Rings when a running countdown reaches 0:00, once; a stopwatch has no sound. */
	#setBell(timer: dayTimers.PublicDayTimer | undefined, sound: string | undefined): void {
		const known = isGameSound(sound) ? sound : undefined;
		const running = timer && timer.mode === 'down' && dayTimers.isRunning(timer);
		const key = running && known ? JSON.stringify([timer, known]) : undefined;
		if (key === this.#bellFor) return;
		clearTimeout(this.#bell);
		this.#bell = undefined;
		this.#bellFor = key;
		if (!key || !timer || !known) return;
		const left = dayTimers.remaining(timer, Date.now());
		if (left > 0) this.#bell = setTimeout(() => hearGameSound(known, 'timeUp'), left);
	}

	#askForTap(): void {
		if (this.#asked || audio()?.state !== 'suspended') return;
		this.#asked = true;
		toast(t('settings.soundOutputTownHeard'));
	}
}
