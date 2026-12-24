import { untrack } from 'svelte';
import { isIos } from '#lib/core/install/install-route.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

/** The window's first size in CSS pixels: the rail and a readable view; the person resizes it. */
const WIDTH = 560;
const HEIGHT = 860;

/**
 * Whether this device can put a game's pane in a second window: a computer. A phone or tablet
 * opens a new window as a tab over the game, and an app on an iPhone's Home Screen opens none
 * (web.dev/learn/pwa/windows).
 */
export function canPopOut(): boolean {
	if (typeof window === 'undefined') return false;
	const { userAgent, maxTouchPoints } = navigator;
	if (/Android/.test(userAgent) || isIos({ userAgent, maxTouchPoints, standalone: false }))
		return false;
	return matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** Full-screen views up on the board's window now: the grim cover, a card shown to a player. */
let covers = $state(0);

/**
 * While something covers the whole board so that nothing secret shows, the pane's own window
 * shows nothing either. Returns what to call once the cover is gone.
 */
export function coverPaneWindow(): () => void {
	// Called from effects, which must not run again as the count changes.
	covers = untrack(() => covers) + 1;
	let done = false;
	return () => {
		if (!done) covers -= 1;
		done = true;
	};
}

/**
 * A game's pane in a browser window of its own, for a second screen (Trevor, 2026-12-23: "pop
 * out the right sidebar as a separate screen"; 2026-12-24, picked "A: The whole sidebar"). The
 * window is this same page's: the pane is drawn into it (PaneWindowView), so both always show
 * the same game, and it closes with the page. Closing it puts the pane back beside the board.
 */
export class PaneWindow {
	#window = $state.raw<Window>();

	/** The window the pane is in; none while it is beside the board. */
	get window(): Window | undefined {
		return this.#window;
	}

	get out(): boolean {
		return !!this.#window;
	}

	/** Something covers the board, so the window is blank too. */
	get covered(): boolean {
		return covers > 0;
	}

	/** Opens it. Called straight from a press, or the browser blocks the window. */
	open(): void {
		if (this.#window) return;
		const height = Math.min(HEIGHT, screen.availHeight);
		const opened = window.open('', '_blank', `popup,width=${WIDTH},height=${height}`);
		if (opened) this.#window = opened;
		else toast(t('room.pane.blocked'), t('room.pane.blockedDetail'));
	}

	/** Back beside the board. */
	close(): void {
		const own = this.#window;
		this.#window = undefined;
		own?.close();
	}
}
