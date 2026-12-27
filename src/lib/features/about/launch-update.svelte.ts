/**
 * The update screen at launch (Trevor, 2026-12-23: "Should we not allow launch until app update
 * is loaded like discord?"). When the app opens and a newer build is found before the person has
 * touched anything, `LaunchScreen` covers the page while the build downloads, and the app then
 * starts on it. There is no time limit (Trevor, 2026-12-24: "I want a user to force an open past
 * an update"): only "Open now", or a download that fails, opens the app as it is, and then the
 * build carries on behind it and takes over as any other does (auto-update.svelte.ts).
 *
 * While it downloads, the screen lists what's new (Trevor, 2026-12-24: "Can we allow people to
 * read changelog of downloading items while the download commences?"; he picked the list on the
 * screen). Once the build is in, it waits for "Update now", unless the device turned on "Open
 * when ready" (Trevor, 2026-12-26; he picked off meaning it always waits).
 *
 * Opening the app is also coming back to it after `AWAY_MS` in the background (Trevor,
 * 2026-12-26: "I am opening the PWA and don't get the update screen"): a phone keeps the
 * installed app in memory, or restores it, so no new page loads. And the launch asks for a newer
 * build itself, because the browser's own check can come minutes later.
 *
 * A fresh load is covered from its first frame while the app asks (Trevor, 2026-12-26: "it
 * opened to the real app for a split second before loading to the updater. Should go straight
 * to the updater"): the logo alone, until the answer says open or update. Offline it opens at
 * once, and a slow answer is given `LAUNCH_MS`; a build found after that is offered by the
 * update card, never by covering the app. Coming back to a page already on screen is covered
 * only once a build is found. A game, a room and a bag draw never wait, nor does coming back
 * to a dialog, a text field or signing in.
 *
 * Workshop items on Latest update under the same screen, in the same list (Trevor, 2026-12-27:
 * "Update on load should also reflect workshop items"; he picked one list). A fresh load checks
 * them with the build, the screen also covers for items alone, and the app doesn't start on a
 * new build until they are in. A check slower than `LAUNCH_MS` leaves them to the popup.
 *
 * A device that chose "After opening" on About never gets the screen.
 */
import { guardBlocksReload, isGuarded } from '#lib/features/shell/shell.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { AWAY_MS } from './auto-update.svelte.ts';
import { LAUNCHED_KEY } from './launched.ts';
import { startItems, type StartRun } from './start-items.svelte.ts';
import { fetchChanges, updateCheck, type UpdateCheck } from './update-check.svelte.ts';
import type { Changes } from './update-notes.ts';

/** The longest the launch waits to hear of a newer build. */
export const LAUNCH_MS = 3000;

/** What the launch does next, given how far the update check has got. */
export type LaunchStep = 'take' | 'cover' | 'open' | 'wait';

export function launchStep(result: UpdateCheck, ready: boolean, showing: boolean): LaunchStep {
	if (ready || result === 'ready') return 'take';
	if (result === 'downloading') return 'cover';
	// The download failed, or was no update after all.
	return showing ? 'open' : 'wait';
}

/**
 * The tab's note of the app (sessionStorage, which outlives a reload and a restore): '1' while it
 * is in front, else when it went to the background.
 */
function note(value: string): string | null {
	try {
		const last = sessionStorage.getItem(LAUNCHED_KEY);
		sessionStorage.setItem(LAUNCHED_KEY, value);
		return last;
	} catch {
		// Storage blocked: a reload couldn't be told from a launch, so it never waits.
		return '1';
	}
}

/** Whether a load is an opening: the tab's first, or a restore after a while in the background. */
export function isOpening(last: string | null, now: number): boolean {
	if (last === null) return true;
	const hiddenAt = Number(last);
	return hiddenAt > 1 && now - hiddenAt >= AWAY_MS;
}

/** Coming back would lose something to a reload: a dialog, or a field being written in. */
function midTask(): boolean {
	return (
		guardBlocksReload() ||
		!!document.querySelector('[role="dialog"], [role="alertdialog"]') ||
		!!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
	);
}

/** Where the app is, asked each time it opens. */
export interface LaunchPlace {
	/** A game or a room is on screen (shell.ts `showsAppShell`). */
	gamePage: () => boolean;
	/** Signing in, which may mean a trip to the mail app and back. */
	signingIn: () => boolean;
}

export class LaunchUpdate {
	/** The update screen covers the page. */
	showing = $state(false);
	/** It covers while the app asks whether there is a newer build: no list, no button yet. */
	checking = $state(false);
	/** The new build is taking over: the page is about to load again. */
	taking = $state(false);
	/** The build is in, and waits for "Update now". */
	held = $state(false);
	/** What the downloading build changed; undefined while asked, null when it couldn't be. */
	news = $state<Changes | null | undefined>();
	/** This opening lists the Workshop items it updates. */
	withItems = $state(false);
	/** The screen is up for those alone: there is no newer build. */
	only = $state(false);
	#over = true;
	/** Counts the openings, so an old answer never opens a later one. */
	#opening = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#itemsTimer: ReturnType<typeof setTimeout> | undefined;

	/** Begins watching as the app opens, and as it comes back; returns the cleanup. */
	start(place: LaunchPlace): () => void {
		// The app inside a frame of itself (app-frame.ts) is not a launch.
		if (window.top !== window) return () => {};
		let hiddenAt: number | undefined;
		if (document.visibilityState === 'hidden') hiddenAt = Date.now();
		else if (isOpening(note('1'), Date.now()) && !place.gamePage()) this.#begin(true);
		const onVisibility = () => {
			if (document.visibilityState === 'hidden') {
				hiddenAt = Date.now();
				note(String(hiddenAt));
				return;
			}
			note('1');
			const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt;
			hiddenAt = undefined;
			if (away < AWAY_MS || this.showing || this.taking) return;
			// A build already stored takes over by itself on return (auto-update.svelte.ts).
			if (updateCheck.ready || place.gamePage() || place.signingIn() || midTask()) return;
			// The page is already in front of them: covered only once a build is found.
			this.#begin(false);
		};
		// Someone already using the page is never covered.
		const onTouch = () => {
			if (!this.showing) this.open();
		};
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('pointerdown', onTouch, true);
		window.addEventListener('keydown', onTouch, true);
		return () => {
			this.open();
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('pointerdown', onTouch, true);
			window.removeEventListener('keydown', onTouch, true);
		};
	}

	/**
	 * An opening: asks for a newer build, and waits a moment for the answer. `cover` says the
	 * app is not yet in front of anyone, so it can be covered from the start.
	 */
	#begin(cover: boolean): void {
		const worker = navigator.serviceWorker;
		const asked = worker?.getRegistration?.().then(async (registration) => {
			await registration?.update().catch(() => {});
			return !!(registration?.installing || registration?.waiting);
		});
		this.withItems = false;
		this.only = false;
		// "After opening": the build still downloads, with no screen over the app.
		if (preferences.current.updateOrder === 'after') {
			void asked?.catch(() => {});
			return;
		}
		clearTimeout(this.#timer);
		this.#over = false;
		this.news = undefined;
		this.#timer = setTimeout(() => this.open(), LAUNCH_MS);
		const opening = ++this.#opening;
		let items: StartRun | undefined;
		// Not on a first visit, which has nothing to update, nor offline, nor over a draw.
		if (cover && worker?.controller && navigator.onLine !== false && !isGuarded()) {
			this.showing = true;
			this.checking = true;
			items = startItems.start();
			this.withItems = true;
			clearTimeout(this.#itemsTimer);
			this.#itemsTimer = setTimeout(() => {
				if (!startItems.checked) this.withItems = false;
			}, LAUNCH_MS);
		}
		const nothingNew = async () => {
			await items?.found;
			if (opening !== this.#opening || !this.checking) return;
			if (items && this.withItems && startItems.items.length > 0) this.#coverItems(items);
			else this.open();
		};
		void asked?.then((newer) => {
			if (!newer) void nothingNew();
		}, nothingNew);
		// A download already under way reports nothing new to `follow`.
		if (updateCheck.result === 'downloading') this.follow('downloading', updateCheck.ready);
	}

	/** The update check got further. */
	follow(result: UpdateCheck, ready: boolean): void {
		if (this.#over) return;
		const step = launchStep(result, ready, this.showing && !this.checking);
		if (step === 'open') this.open();
		if (step === 'cover') this.#cover();
		if (step === 'take') void this.#take();
	}

	/** The screen's "Open when ready" switch; turned on over an update that waits, it opens now. */
	openWhenReady(on: boolean): void {
		preferences.update({ openWhenReady: on });
		if (on && this.held) this.update();
	}

	/** "Update now", on a build that is in; "Open", once the items alone are. */
	update(): void {
		if (this.only) return this.open();
		this.held = false;
		this.taking = true;
		void updateCheck.refresh();
	}

	/** Opens the app as it is. */
	open(): void {
		clearTimeout(this.#timer);
		this.#over = true;
		this.checking = false;
		if (this.taking) return;
		this.showing = false;
		this.held = false;
	}

	/** No newer build, but Workshop items to update: the screen is theirs until they are in. */
	#coverItems(items: StartRun): void {
		if (isGuarded()) return this.open();
		clearTimeout(this.#timer);
		this.#over = true;
		this.checking = false;
		this.only = true;
		const opening = this.#opening;
		void items.done.then(() => {
			if (opening !== this.#opening || !this.showing) return;
			if (preferences.current.openWhenReady) this.open();
			else this.held = true;
		});
	}

	#cover(): void {
		if (this.showing && !this.checking) return;
		// A bag draw or a game came up meanwhile.
		if (isGuarded()) return this.open();
		clearTimeout(this.#timer);
		this.checking = false;
		this.showing = true;
		void fetchChanges().then((news) => (this.news = news));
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
		// The items finish first: the new build's page would start them over.
		if (this.withItems && !startItems.finished) {
			this.taking = false;
			const opening = this.#opening;
			await startItems.start().done;
			// "Open now" was pressed meanwhile: the build waits behind the update card.
			if (opening !== this.#opening || !this.showing) return;
			this.taking = true;
		}
		if (!preferences.current.openWhenReady) {
			this.taking = false;
			this.held = true;
			return;
		}
		await updateCheck.refresh();
	}
}

export const launchUpdate = new LaunchUpdate();
