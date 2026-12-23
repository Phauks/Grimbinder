/**
 * The update screen at launch (Trevor, 2026-12-23: "Should we not allow launch until app update
 * is loaded like discord?"; he picked waiting 5 seconds at most). When the app opens and a newer
 * build is found before the person has touched anything, `LaunchScreen` covers the page while the
 * build downloads, and the app then starts on it. "Open now", or the time running out, opens the
 * app as it is; the build carries on behind it and takes over as any other does
 * (auto-update.svelte.ts).
 *
 * It never waits for the check itself, only for a build the check found, so opening with no
 * signal or nothing new is as quick as before. A game, a room and a bag draw never wait.
 */
import { isGuarded } from '#lib/features/shell/shell.ts';
import { LAUNCHED_KEY } from './launched.ts';
import { updateCheck, type UpdateCheck } from './update-check.svelte.ts';

/** The longest the screen holds the app back. */
export const LAUNCH_WAIT_MS = 5000;
/** A build found later than this after opening is no longer the launch's. */
export const LAUNCH_MS = 3000;

/** What the launch does next, given how far the update check has got. */
export type LaunchStep = 'take' | 'cover' | 'open' | 'wait';

export function launchStep(result: UpdateCheck, ready: boolean, showing: boolean): LaunchStep {
	if (ready || result === 'ready') return 'take';
	if (result === 'downloading') return 'cover';
	// The download failed, or was no update after all.
	return showing ? 'open' : 'wait';
}

/** Whether this is the tab's first opening of the app, noting that it has happened. */
function firstOpening(): boolean {
	try {
		if (sessionStorage.getItem(LAUNCHED_KEY)) return false;
		sessionStorage.setItem(LAUNCHED_KEY, '1');
		return true;
	} catch {
		// Storage blocked: a reload couldn't be told from a launch, so it never waits.
		return false;
	}
}

export class LaunchUpdate {
	/** The update screen covers the page. */
	showing = $state(false);
	/** The new build is taking over: the page is about to load again. */
	taking = $state(false);
	#over = true;
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** Begins watching as the app opens; `gamePage` says it opened at a game or a room. */
	start(gamePage: boolean): () => void {
		const first = firstOpening();
		// The app inside a frame of itself (app-frame.ts) is not a launch.
		if (!first || gamePage || window.top !== window) return () => {};
		this.#over = false;
		this.#timer = setTimeout(() => this.open(), LAUNCH_MS);
		// Someone already using the page is never covered.
		const onTouch = () => {
			if (!this.showing) this.open();
		};
		window.addEventListener('pointerdown', onTouch, true);
		window.addEventListener('keydown', onTouch, true);
		return () => {
			this.open();
			window.removeEventListener('pointerdown', onTouch, true);
			window.removeEventListener('keydown', onTouch, true);
		};
	}

	/** The update check got further. */
	follow(result: UpdateCheck, ready: boolean): void {
		if (this.#over) return;
		const step = launchStep(result, ready, this.showing);
		if (step === 'open') this.open();
		if (step === 'cover') this.#cover();
		if (step === 'take') void this.#take();
	}

	/** Opens the app as it is. */
	open(): void {
		clearTimeout(this.#timer);
		this.#over = true;
		if (!this.taking) this.showing = false;
	}

	#cover(): void {
		if (this.showing) return;
		// A bag draw or a game came up meanwhile.
		if (isGuarded()) return this.open();
		clearTimeout(this.#timer);
		this.showing = true;
		this.#timer = setTimeout(() => this.open(), LAUNCH_WAIT_MS);
	}

	async #take(): Promise<void> {
		this.#cover();
		if (this.#over) return;
		clearTimeout(this.#timer);
		this.#over = true;
		this.taking = true;
		await updateCheck.identify();
		// It can't open a game saved by this build, so a game to go back to stays playable: the
		// update card offers it instead.
		if (updateCheck.newFormat) {
			this.taking = false;
			this.showing = false;
			return;
		}
		await updateCheck.refresh();
	}
}

export const launchUpdate = new LaunchUpdate();
