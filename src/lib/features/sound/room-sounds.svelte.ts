import { untrack } from 'svelte';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
import { isAmbienceId } from '#lib/core/sound/ambience.ts';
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
import type { RoomSoundPack } from '#lib/core/sync/room-sound-packs.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { ambience } from './ambience.ts';
import { hearGameSound, soundboard } from './soundboard.svelte.ts';
import { roomPacks } from './room-packs.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';
import { storytellerSounds } from './storyteller-sounds.svelte.ts';
import { audio, unlockOnFirstTap } from './sound.ts';

/**
 * The Storyteller's sounds never play on the Storyteller's own device (Trevor, 2026-10-30: "Do
 * not play audio from storytellers device ... it identifies where a storyteller is in a room.
 * Only play remote on other devices"). The board names them, and the Public Town tablet and
 * players' phones play them, as Play on chooses (`SoundOutput`).
 */

const chosen = (part: 'timerSound' | 'chatEnter' | 'chatLeave', sound: string) =>
	sound === 'none' ? {} : { [part]: sound };

/**
 * What the room's devices play for the board's game now: the day or night recording, unless
 * the soundboard is paused, and the sound the day timer ends with. Read in an effect, so the
 * public table follows Settings > Sound.
 */
export function gameSound(phase: PlayersPhase | undefined): PublicSound {
	const prefs = preferences.current;
	const scene =
		!phase || phase.kind === 'setup' ? undefined : phase.kind === 'night' ? 'night' : 'day';
	const chosenAmbience =
		scene && phase && phase.kind !== 'setup' && prefs.ambienceOn && !soundboard.paused
			? soundPacks.music(prefs[`${scene}Ambience`], scene, phase.number)
			: undefined;
	return {
		on: prefs.soundOutput,
		...(isAmbienceId(chosenAmbience)
			? { ambience: { id: chosenAmbience, level: prefs.ambienceLevel } }
			: {}),
		...chosen('timerSound', prefs.momentSounds.timeUp),
		...chosen('chatEnter', prefs.momentSounds.chatEnter),
		...chosen('chatLeave', prefs.momentSounds.chatLeave)
	};
}

/** A number from 0 to 1 that every device with this timer works out the same. */
const rollOf = (timer: dayTimers.PublicDayTimer): number => ((timer.startedAt ?? 0) % 997) / 997;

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
	readonly #stopFollowing: () => void;

	/** The packs the room keeps, as this device was last told. */
	#offered = $state.raw<{ code: string; packs: readonly RoomSoundPack[] }>();

	/** `trusts` says whether this device may load a pack; every one when left out. */
	constructor(listener: SoundListener, trusts: (pack: RoomSoundPack) => boolean = () => true) {
		this.#listener = listener;
		unlockOnFirstTap();
		// This device's Volume, and a pack arriving, change what plays now, not at the next copy.
		this.#stopFollowing = $effect.root(() => {
			$effect(() => {
				void preferences.current.soundVolume;
				void preferences.current.deviceAmbience;
				void preferences.current.skippedSoundTags;
				// Music starts once its pack is here from the room.
				void soundPacks.room;
				void soundPacks.packs;
				untrack(() => {
					ambience.refresh();
					soundboard.applySkips();
					soundboard.applyVolume();
				});
			});
			// The packs load once the player says yes to the sounds, and trusts them.
			$effect(() => {
				const offered = this.#offered;
				if (!offered) return;
				const wanted = this.#allowed() ? offered.packs.filter(trusts) : [];
				untrack(() => void roomPacks.take(offered.code, offered.packs, wanted));
			});
		});
	}

	/** The table last followed, to play once the player says yes. */
	#table: PublicGameState | undefined;
	/** The players are apart, as online (`hearsAmbience`). */
	#apart = false;

	/** Says whether the room's call has voice, here or on Discord: its players are apart then. */
	hearApart(apart: boolean): void {
		if (apart === this.#apart) return;
		this.#apart = apart;
		if (this.#table) this.follow(this.#table);
	}

	/**
	 * A player's phone plays the Storyteller's sounds only once its player said yes (Trevor,
	 * 2026-11-14); the Public Town tablet is the table's speaker and always plays them.
	 */
	#allowed(): boolean {
		return this.#listener !== 'phones' || storytellerSounds.on;
	}

	/** The packs the Storyteller's sounds come from, as the room names them now. */
	offer(code: string, packs: readonly RoomSoundPack[]): void {
		if (JSON.stringify(packs) !== JSON.stringify(this.#offered?.packs ?? []))
			this.#offered = { code, packs };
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
			sound && this.#allowed() && hearsAmbience(sound.on, this.#listener, this.#apart)
				? sound.ambience
				: undefined;
		if (cue) this.#askForTap();
		ambience.follow(cue);
		this.#chat = heard ? { chatEnter: sound.chatEnter, chatLeave: sound.chatLeave } : {};
		this.#setBell(heard ? dayTimers.parsePublicTimer(table?.timer) : undefined, sound?.timerSound);
	}

	/** What entering and leaving a private chat play now, as the table says. */
	#chat: Pick<PublicSound, 'chatEnter' | 'chatLeave'> = {};

	/** This player went into a private chat, or out of one, in the game's call. */
	privateChat(entered: boolean): void {
		const moment = entered ? 'chatEnter' : 'chatLeave';
		const sound = this.#chat[moment];
		if (sound) hearGameSound(soundPacks.variation(sound, moment), moment);
	}

	/** Leaving the room: everything it started stops. */
	stop(): void {
		this.#stopFollowing();
		roomPacks.clear();
		if (this.#listener === 'phones') storytellerSounds.forget();
		this.#table = undefined;
		ambience.follow(undefined);
		soundboard.fromStoryteller({ command: 'stop' });
		this.#setBell(undefined, undefined);
	}

	/**
	 * Rings when a running countdown reaches 0:00, once; a stopwatch has no sound, and a slow
	 * game's day ends at any hour, in silence.
	 */
	#setBell(timer: dayTimers.PublicDayTimer | undefined, sound: string | undefined): void {
		const known = isGameSound(sound) ? sound : undefined;
		const running = timer && !timer.slow && timer.mode === 'down' && dayTimers.isRunning(timer);
		const key = running && known ? JSON.stringify([timer, known]) : undefined;
		if (key === this.#bellFor) return;
		clearTimeout(this.#bell);
		this.#bell = undefined;
		this.#bellFor = key;
		if (!key || !timer || !known) return;
		const left = dayTimers.remaining(timer, Date.now());
		if (left > 0)
			this.#bell = setTimeout(
				// Every phone picks from the same number, so they ring the same one of a pack's several.
				() => hearGameSound(soundPacks.variation(known, 'timeUp', rollOf(timer)), 'timeUp'),
				left
			);
	}

	#askForTap(): void {
		if (this.#asked || audio()?.state !== 'suspended') return;
		this.#asked = true;
		toast(t('settings.soundOutputTownHeard'));
	}
}
