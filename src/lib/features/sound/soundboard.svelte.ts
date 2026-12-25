import type { Player } from 'tone';
import {
	BOARD_SOUNDS,
	boardSound,
	boardSoundUrl,
	DEFAULT_MOMENT_SOUNDS,
	FOLLOW_AFTER_SECONDS,
	isGameSound,
	isMadeSound,
	MADE_SOUND_SECONDS,
	soundLoops,
	type SoundMoment
} from '#lib/core/sound/soundboard.ts';
import type { SoundFor, TownSoundCommand } from '#lib/core/sync/room-sound.ts';
import { keepOffline } from '#lib/features/offline/keep-offline.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { ambience } from './ambience.ts';
import { recording } from './recording.ts';
import { isPackSoundId } from '#lib/core/sound/sound-pack.ts';
import { roomPacks } from './room-packs.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';
import { audio, claimSpeaker, playSound, stopSound, unlockSound, vibrate } from './sound.ts';

/**
 * Plays the game's sounds in the room (Trevor, 2026-11-19: the full sound flow): the sound each
 * moment of a game plays by itself (Dusk, Dawn, an execution, the game's end; the day timer's
 * own are sent with the timer and Back to town), and the one the Storyteller plays from the
 * pane's Sounds. One sound plays at a time, a new one cutting off the one before, and a second
 * tap stops it. A recording that loops (a heartbeat) plays until stopped. Pause (Trevor,
 * 2026-10-27) holds the sound where it is and silences day and night sound until Resume;
 * playing another sound ends the pause. Recordings play on Tone.js, loaded the first time one
 * plays; the made sounds (bell, chime, clock tower, buzzer) are `playSound`'s.
 *
 * None of them sound on the Storyteller's own device (Trevor, 2026-10-30: it "identifies where
 * a storyteller is in a room. Only play remote on other devices"). Play on (plan U10) sends
 * each to the Public Town tablet, the players' phones or both, through the room: the board's
 * room connects `town`, and those devices play them with `fromStoryteller`. A recording still
 * runs here, silent, so the pane shows what is playing; without a room nothing is heard. A
 * preview in Settings is the one sound heard on the device it is chosen on.
 */

type Tone = typeof import('tone');

/** Whose phones a sound is for, and whether it waits for the one playing to end. */
interface PlayFor extends SoundFor {
	after?: boolean;
}

/** How long a moment waits for its pack to load from the room before its default plays. */
const MOMENT_WAIT_MS = 2000;
/** How long a sound the Storyteller played from the pane waits for its pack. */
const PLAYED_WAIT_MS = 15_000;
/** Seconds a stopped sound takes to fade out. */
const FADE = 0.3;

interface Voice {
	id: string;
	player: Player;
	data: AudioBuffer;
	/** When the recording began, on the audio clock, for where to pause. */
	startedAt: number;
}

interface Held {
	id: string;
	data: AudioBuffer;
	/** Seconds into the recording where it was paused. */
	at: number;
}

let loading: Promise<Tone | undefined> | undefined;

/** Tone.js on the app's one audio context, so it shares its volume and output. */
function tone(ctx: AudioContext): Promise<Tone | undefined> {
	loading ??= import('tone')
		.then((Tone) => {
			Tone.setContext(ctx);
			// Sound at the tap, not a tenth of a second after.
			Tone.getContext().lookAhead = 0;
			return Tone;
		})
		.catch(() => {
			loading = undefined;
			return undefined;
		});
	return loading;
}

class Soundboard {
	/** The recording playing now, or held by Pause, for the pane's Play and Stop. */
	playing = $state<string | undefined>();
	paused = $state(false);
	/**
	 * Sends a command to the devices Play on names, while this device's board has a room;
	 * false when the room can't be reached.
	 */
	town: ((command: TownSoundCommand, who?: SoundFor) => boolean) | undefined;
	#voice: Voice | undefined;
	/** A recording asked for and still loading, so a stop before it loads cancels it. */
	#pending: string | undefined;
	#held: Held | undefined;
	#bus: import('tone').Gain | undefined;
	#keptOffline = false;
	/** Sounds waiting for the one playing to end, oldest first. */
	#next: (() => void)[] = [];
	/** Ends that wait when the sound playing is a long one, or a made one. */
	#nextTimer: ReturnType<typeof setTimeout> | undefined;
	/** When the made sound playing here falls silent, on the page's clock. */
	#madeUntil = 0;
	/** Sounds here are heard: they came from the Storyteller, or are a preview in Settings. */
	#heard = false;

	isPlaying(id: string): boolean {
		return this.playing === id;
	}

	/** Plays a sound, stops it when it is playing, or resumes it when paused. */
	toggle(id: string): void {
		if (this.isPlaying(id)) {
			if (this.paused) this.resume();
			else this.stop();
		} else this.play(id);
	}

	/**
	 * Plays a sound in the room, cutting off the one before, or with `after` once that one ends;
	 * `moment` is what it plays for. With `who.members` it is those players' own, on their phones
	 * alone.
	 */
	play(id: string, moment?: SoundMoment, { after = false, ...who }: PlayFor = {}): void {
		if (!isGameSound(id)) return;
		this.town?.(
			{ command: 'play', id, ...(moment ? { moment } : {}), ...(after ? { after } : {}) },
			who
		);
		// Trying a pack in the demo game, everything is heard here: no one else is at that table.
		const trying = soundPacks.trial !== undefined;
		if (who.members && !trying) return;
		this.#hear(trying);
		this.#playNow(id, moment, after);
	}

	#playNow(id: string, moment: SoundMoment | undefined, after: boolean): void {
		const run = () => {
			this.#endPause();
			void this.#play(id, moment);
		};
		if (after) return this.#after(run);
		this.#dropNext();
		run();
	}

	/** Runs `run` when the sound playing ends, or `FOLLOW_AFTER_SECONDS` from now if sooner. */
	#after(run: () => void): void {
		if (!this.#next.length && this.#left() <= 0) return run();
		this.#next.push(run);
		if (this.#next.length === 1) this.#waitForNext();
	}

	/** The most the sound playing may hold up the next one, in milliseconds. */
	#left(): number {
		const longest = FOLLOW_AFTER_SECONDS * 1000;
		if (this.playing !== undefined) return longest;
		return Math.min(this.#madeUntil - performance.now(), longest);
	}

	#waitForNext(): void {
		clearTimeout(this.#nextTimer);
		this.#nextTimer = setTimeout(() => this.#runNext(), Math.max(this.#left(), 0));
	}

	#runNext(): void {
		clearTimeout(this.#nextTimer);
		this.#next.shift()?.();
		if (this.#next.length) this.#waitForNext();
	}

	/** Forgets what waits: another sound was played or stopped since. */
	#dropNext(): void {
		clearTimeout(this.#nextTimer);
		this.#next = [];
	}

	/** Plays a sound on this device alone, as chosen in Settings, so it can be heard. */
	preview(id: string): void {
		this.#hear(true);
		this.#endPause();
		void this.#play(id, undefined, true);
	}

	/** Stops the sound heard here when its tags are now ones this device skips. */
	applySkips(): void {
		if (this.#heard && this.playing !== undefined && soundPacks.skipped(this.playing))
			this.#stopHere();
	}

	/** Plays what the Storyteller sent the room (plan U10). */
	fromStoryteller(command: TownSoundCommand): void {
		this.#hear(true);
		if (command.command === 'play') {
			this.#playNow(command.id, command.moment, command.after === true);
			return;
		}
		this.#dropNext();
		if (command.command === 'stop') this.#stopHere();
		else if (command.command === 'pause') this.#pauseHere();
		else this.#resumeHere();
	}

	/** Whether sounds here are heard, cutting off any of the other kind still playing. */
	#hear(heard: boolean): void {
		if (this.#heard === heard) return;
		this.#stopHere();
		this.#heard = heard;
		this.applyVolume();
	}

	#level(): number {
		return this.#heard ? preferences.current.soundVolume : 0;
	}

	/** `preview` is a sound tried on this device in Settings, heard whatever it is tagged. */
	async #play(id: string, moment?: SoundMoment, preview = false): Promise<void> {
		// Kept silent: what plays now goes on.
		if (id === 'none') return;
		// A sound pack's recording is held in its pack. A device without the pack plays the
		// moment's own default, so a phone or the Town Square isn't silent at Dusk.
		if (isPackSoundId(id) && moment && !soundPacks.sound(id)) {
			await soundPacks.load();
			if (!(await this.#arrives(id, MOMENT_WAIT_MS))) return;
			if (!soundPacks.sound(id))
				return this.#play(DEFAULT_MOMENT_SOUNDS[moment], undefined, preview);
		}
		this.#stopHere();
		if (isMadeSound(id)) {
			this.#madeUntil = performance.now() + MADE_SOUND_SECONDS[id] * 1000;
			if (this.#heard) playSound(id);
			return;
		}
		if (isPackSoundId(id)) {
			await soundPacks.load();
			if (!(await this.#arrives(id, PLAYED_WAIT_MS))) return;
		}
		if (this.#heard && !preview && soundPacks.skipped(id)) return;
		const packed = soundPacks.sound(id)?.sound;
		const sound = boardSound(id);
		const url = packed ? packed.audio : sound && boardSoundUrl(sound);
		const ctx = audio();
		if (!url || !ctx || (this.#level() <= 0 && this.#heard)) return;
		if (this.#heard) claimSpeaker();
		unlockSound();
		if (!this.#keptOffline) {
			// Every sound, so a game later on with no signal can still play them all.
			this.#keptOffline = true;
			keepOffline(BOARD_SOUNDS.map(boardSoundUrl));
		}
		this.#pending = id;
		this.#mark();
		const [Tone, data] = await Promise.all([tone(ctx), recording(ctx, url)]);
		if (this.#pending !== id || !Tone || !data) {
			if (this.#pending === id) this.#pending = undefined;
			this.#mark();
			return;
		}
		this.#pending = undefined;
		this.#start(Tone, ctx, { id, data, at: 0 });
	}

	/**
	 * Waits for a pack's sound still on its way from the room, `most` milliseconds at most;
	 * false when another sound was played, or this one stopped, meanwhile.
	 */
	async #arrives(id: string, most: number): Promise<boolean> {
		const arrival = soundPacks.sound(id) ? undefined : roomPacks.arrival(id, most);
		if (!arrival) return true;
		this.#pending = id;
		this.#mark();
		await arrival;
		if (this.#pending !== id) return false;
		this.#pending = undefined;
		this.#mark();
		return true;
	}

	#start(Tone: Tone, ctx: AudioContext, { id, data, at }: Held): void {
		this.#bus ??= new Tone.Gain(this.#level()).toDestination();
		const player = new Tone.Player(data).connect(this.#bus);
		player.loop = soundLoops(id) || soundPacks.sound(id)?.sound.loop === true;
		player.fadeOut = FADE;
		const voice: Voice = { id, player, data, startedAt: ctx.currentTime - at };
		player.onstop = () => {
			if (this.#voice === voice) {
				this.#voice = undefined;
				this.#mark();
				if (this.#next.length) this.#runNext();
			}
			// After the fade, so the end isn't cut short.
			setTimeout(() => player.dispose(), FADE * 1000);
		};
		this.#voice = voice;
		player.start(undefined, at);
		this.#mark();
	}

	/** Follows a change of the device's volume, or of Play on, while a sound plays. */
	applyVolume(): void {
		const ctx = audio();
		if (!ctx) return;
		this.#bus?.gain.setTargetAtTime(this.#level(), ctx.currentTime, 0.05);
	}

	/** Holds the sound where it is, and day and night sound, until resumed. */
	pause(): void {
		if (this.paused) return;
		this.town?.({ command: 'pause' });
		this.#pauseHere();
	}

	#pauseHere(): void {
		const ctx = audio();
		if (this.paused || !ctx) return;
		const voice = this.#voice;
		let held: Held | undefined;
		if (voice) {
			const elapsed = ctx.currentTime - voice.startedAt;
			const at = voice.player.loop ? elapsed % voice.data.duration : elapsed;
			if (at < voice.data.duration) held = { id: voice.id, data: voice.data, at };
		}
		this.#stopHere();
		this.#held = held;
		this.paused = true;
		ambience.setPaused(true);
		this.#mark();
	}

	/** Carries on from where Pause held everything. */
	resume(): void {
		if (this.paused) this.town?.({ command: 'resume' });
		this.#resumeHere();
	}

	#resumeHere(): void {
		const held = this.#held;
		const ctx = audio();
		this.#endPause();
		if (!held || !ctx) return;
		if (this.#heard) claimSpeaker();
		unlockSound();
		void tone(ctx).then((Tone) => {
			if (!Tone || this.paused) return;
			this.#start(Tone, ctx, held);
		});
	}

	/** Ends a pause without resuming, as when another sound plays. */
	#endPause(): void {
		if (!this.paused) return;
		this.paused = false;
		this.#held = undefined;
		ambience.setPaused(false);
		this.#mark();
	}

	/** Stops the sound playing, with a short fade. */
	stop(): void {
		this.#dropNext();
		this.town?.({ command: 'stop' });
		this.#stopHere();
	}

	#stopHere(): void {
		const voice = this.#voice;
		this.#voice = undefined;
		voice?.player.stop();
		stopSound();
		this.#madeUntil = 0;
		this.#pending = undefined;
		this.#held = undefined;
		this.#mark();
	}

	/** Updates what the pane shows playing. */
	#mark(): void {
		this.playing = this.#voice?.id ?? this.#pending ?? this.#held?.id;
	}
}

export const soundboard = new Soundboard();

/**
 * A sound the Storyteller's room sent with the timer running out or Back to town: played here
 * as any other of their sounds, after a vibration where the phone's settings allow it.
 */
export function hearGameSound(
	id: string | undefined,
	moment: SoundMoment,
	{ buzz = false } = {}
): void {
	if (buzz && preferences.current.timerVibrate) vibrate();
	if (id && isGameSound(id)) soundboard.fromStoryteller({ command: 'play', id, moment });
}

/** Plays a sound on this device alone, as it is chosen in Settings. */
export function previewSound(id: string): void {
	if (isGameSound(id)) soundboard.preview(id);
}
