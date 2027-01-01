import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
import { livingByTeam } from '#lib/core/rules/day/voting.ts';
import { quietStartRule } from '#lib/core/rules/day/quiet-start.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { unlockSound, vibrate } from '#lib/features/sound/sound.ts';
import { keepTimer, keptTimer, type KeptTimer } from './timer-store.ts';
import { keepScreenAwake } from './timer-wake-lock.ts';

const { adjust, dayTimer, elapsed, isFresh, isOver, isRunning, pause, remaining, shown, start } =
	dayTimers;
type DayTimer = dayTimers.DayTimer;

/** An untouched timer for this many living players, at the game's own length. */
function newTimer(alive: number): DayTimer {
	const { timerPerPlayer, timerMinutes } = gameSettings.current;
	return dayTimer(alive, timerPerPlayer, timerMinutes);
}

/**
 * The day timer's live state (Trevor, 2026-10-17). One timer for the app, kept outside the
 * day sheet so closing and reopening it doesn't stop it, and so the board can show it too
 * (`DayTimer.svelte`, or read `clock`, `running`, `done`). Until it is started or changed by
 * hand its length follows the living players (`follow`). It counts down, stopping at 0:00,
 * or up past the target, by the `timerMode` setting. When the target is reached the device
 * vibrates where it can, the room plays the chosen sound (`timerSound`, unless `timerSoundOn` is
 * off), and `done` turns on. Counting down to 0:00, by running out or by taking time off, also
 * calls Back to town (`onTimeUp`). While it runs the screen stays on (`timerKeepAwake`), so the
 * phone doesn't lock mid-day. The day being played is kept on the device (timer-store.ts), so a
 * reload or an app update opens it as it was, still running.
 */
class LiveDayTimer {
	#timer = $state<DayTimer>(dayTimer(0));
	now = $state(Date.now());
	#ticker: ReturnType<typeof setInterval> | undefined;
	/** The target was signalled; set again only once it is moved past the time used. */
	#signalled = false;
	/** The length was changed by hand, so it no longer follows the living players. */
	#adjusted = $state(false);
	/**
	 * Started, changed or reset since Back to town (`call-town.ts` turns it off), so the clock
	 * shows its time again and not Town.
	 */
	usedSinceTown = $state(false);
	/** Which game and day the timer is for (`newDay`). */
	#day: string | undefined;
	/**
	 * Goes up as somebody uses the timer, not as a new day or a death sets it: with several
	 * Storytellers each device does that itself (features/room/storytellers).
	 */
	uses = $state(0);
	/** What reaching 0:00 counting down does (`onTimeUp`). */
	#timeUp: (() => void) | undefined;

	get mode(): dayTimers.DayTimerMode {
		return preferences.current.timerMode;
	}
	/** What the clock shows, "m:ss", in the current mode. */
	get clock(): string {
		return shown(this.#timer, this.now, this.mode);
	}
	get remaining(): number {
		return remaining(this.#timer, this.now);
	}
	get elapsed(): number {
		return elapsed(this.#timer, this.now);
	}
	get running(): boolean {
		return isRunning(this.#timer);
	}
	/** The target is reached (0:00 counting down; past it counting up). */
	get done(): boolean {
		return isOver(this.#timer, this.now);
	}
	get fresh(): boolean {
		return isFresh(this.#timer);
	}
	/** Never started, and its length is still the game's own: Reset has nothing to do. */
	get untouched(): boolean {
		return this.fresh && !this.#adjusted;
	}
	/**
	 * What spectators get (`WatchedTimer`). Reads only the timer and its mode, not the ticking
	 * clock, so the room hears of a start, pause or change, not every second.
	 */
	get shared(): dayTimers.SharedDayTimer {
		return { ...this.#timer, mode: this.mode };
	}
	/**
	 * What players' phones and the Public Town get (Trevor, 2026-10-26): the shared timer, always
	 * shown (Trevor, 2026-10-28) and always as a sun (Trevor, 2026-10-29), its time beside it only
	 * while the game's `timerShowTime` is on (Trevor, 2026-12-23).
	 */
	forPlayers(showTime: boolean): dayTimers.PublicDayTimer {
		return { ...this.shared, look: 'sun', ...(showTime ? { showTime } : {}) };
	}
	/** Start is possible: not running, and counting up or with time left. */
	get startable(): boolean {
		return !this.running && (this.mode === 'up' || !this.done);
	}

	/** Matches the length to the living players, and the time each, while untouched. */
	follow(alive: number): void {
		const next = newTimer(alive);
		if (this.untouched && next.durationMs !== this.#timer.durationMs) {
			this.#timer = next;
		}
	}

	/**
	 * Each new day starts the timer again, stopped, at the time per living player (Trevor,
	 * 2026-10-19: "on new day, reset timer to new calculated amount"); a change by hand lasts
	 * only for its day. `day` names the game and day; another game counts as a new day too.
	 * A day whose timer was already used, before the app closed or by another Storyteller, takes
	 * it up where it was.
	 */
	newDay(day: string, alive: number): void {
		if (day === this.#day) return;
		const first = this.#day === undefined;
		this.#day = day;
		if (!this.#takeUp(day) && !first) this.#startAfresh(alive);
	}

	/**
	 * The timer kept for `day`. One that was running goes on; time that ran out while the app was
	 * closed shows as up and calls nobody, however late the app is opened again. False for none.
	 */
	#takeUp(day: string): boolean {
		this.now = Date.now();
		const kept = keptTimer(day, this.now);
		if (!kept) return false;
		this.#stop();
		const { durationMs, elapsedMs, startedAt } = kept.timer;
		this.#timer = { durationMs, elapsedMs, ...(startedAt === undefined ? {} : { startedAt }) };
		this.#adjusted = kept.adjusted;
		this.#signalled = this.done;
		if (!this.running) return true;
		if (this.mode === 'down' && this.done) this.#timer = pause(this.#timer, this.now);
		else {
			this.usedSinceTown = true;
			this.#run();
		}
		return true;
	}

	/** The timer as it stands, for another Storyteller's device to go on with (`goOn`). */
	get standing(): Omit<KeptTimer, 'at'> | undefined {
		if (this.#day === undefined) return undefined;
		return { day: this.#day, timer: this.shared, adjusted: this.#adjusted };
	}

	/** Goes on with the timer as another Storyteller left it, once it is that day here too. */
	goOn({ day, timer, adjusted }: Omit<KeptTimer, 'at'>): void {
		if (day !== this.#day) return keepTimer({ day, timer, adjusted, at: Date.now() });
		this.#stop();
		this.now = Date.now();
		const { durationMs, elapsedMs, startedAt } = timer;
		this.#timer = { durationMs, elapsedMs, ...(startedAt === undefined ? {} : { startedAt }) };
		this.#adjusted = adjusted;
		this.#signalled = this.done;
		if (this.running) {
			this.usedSinceTown = true;
			this.#run();
		}
		this.#keep();
	}

	/** Keeps the timer as it stands; a day it was never used on needs nothing kept. */
	#keep(): void {
		if (this.#day === undefined) return;
		keepTimer(
			this.untouched
				? undefined
				: { day: this.#day, timer: this.shared, adjusted: this.#adjusted, at: Date.now() }
		);
	}

	#run(): void {
		this.#ticker = setInterval(() => this.#tick(), 250);
		keepScreenAwake(preferences.current.timerKeepAwake);
	}

	toggle(): void {
		this.uses++;
		this.now = Date.now();
		if (this.running) {
			this.#timer = pause(this.#timer, this.now);
			this.#stop();
			this.#keep();
			return;
		}
		this.#timer = start(this.#timer, this.now, this.mode);
		if (!this.running) return;
		this.usedSinceTown = true;
		unlockSound();
		this.#signalled = this.done;
		this.#run();
		this.#keep();
	}

	/** Stopped, at the time per living player again. */
	reset(alive: number): void {
		this.uses++;
		this.#startAfresh(alive);
	}

	#startAfresh(alive: number): void {
		this.#stop();
		this.#adjusted = false;
		this.usedSinceTown = true;
		this.#signalled = false;
		this.#timer = newTimer(alive);
		this.now = Date.now();
		this.#keep();
	}

	/** Takes up the game's length, chosen on the timer, at once, even while it runs. */
	relength(alive: number): void {
		this.uses++;
		this.now = Date.now();
		this.#adjusted = false;
		this.usedSinceTown = true;
		this.#timer = dayTimers.relength(this.#timer, newTimer(alive).durationMs, this.now, this.mode);
		this.#signalled = this.done;
		this.#keep();
	}

	adjust(steps: number): void {
		this.uses++;
		this.now = Date.now();
		this.#adjusted = true;
		this.usedSinceTown = true;
		const wasDone = this.done;
		this.#timer = adjust(this.#timer, steps, this.now, this.mode);
		this.#signalled = this.done;
		this.#keep();
		if (this.mode === 'down' && this.done && !wasDone) this.#timeUp?.();
	}

	/**
	 * Runs `timeUp` whenever counting down reaches 0:00, whether the time runs out or is taken
	 * off by hand (Trevor, 2026-11-15: "If timer goes down to 0, should activate back to town.
	 * Such as subtracting"). Set by Back to town (`call-town.ts`), which this can't import.
	 */
	onTimeUp(timeUp: () => void): void {
		this.#timeUp = timeUp;
	}

	/** Turns `timerKeepAwake` on or off, taking effect at once if the timer is running. */
	setKeepAwake(timerKeepAwake: boolean): void {
		preferences.update({ timerKeepAwake });
		keepScreenAwake(timerKeepAwake && this.running);
	}

	#tick(): void {
		this.now = Date.now();
		if (!this.done) return;
		// Counting down stops at 0:00; counting up keeps going.
		if (this.mode === 'down') {
			this.#timer = pause(this.#timer, this.now);
			this.#stop();
			this.#keep();
		}
		if (!this.#signalled) {
			this.#signalled = true;
			// Silent here: the Public Town and phones ring (room-sounds.svelte.ts), so the sound never
			// gives away where the Storyteller sits (Trevor, 2026-10-30).
			if (preferences.current.timerVibrate) vibrate();
			if (this.mode === 'down') this.#timeUp?.();
		}
	}

	#stop(): void {
		if (this.#ticker !== undefined) clearInterval(this.#ticker);
		this.#ticker = undefined;
		keepScreenAwake(false);
	}
}

export const liveDayTimer = new LiveDayTimer();

/**
 * What a board's day timer needs from the game: the living players, for its length, and a quiet
 * start to each day in play (M15b, `quietStart`: the Buddhist's veterans).
 */
export function timerFacts(game: Game, characters: CharacterLookup) {
	return { alive: livingByTeam(game).alive, quiet: quietStartRule(game, characters) };
}
