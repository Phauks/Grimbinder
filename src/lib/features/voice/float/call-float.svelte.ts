/**
 * The call in a small window over other tabs and apps (M186; Trevor, 2026-12-24: "better
 * functionality for not viewing the app but sharing video and audio feed"): whoever is talking,
 * with this device's own microphone and camera. The person opens it from the Call view, and Chrome
 * and Edge open it by themselves when they go to another tab.
 *
 * It is the browser's Document Picture-in-Picture window, one for the whole app, so it stays as
 * the person moves from screen to screen: each screen hands it that screen's call
 * (game-call.svelte.ts).
 */
import { mount, unmount, untrack } from 'svelte';
import { dressWindow } from '#lib/ui/popout/dress-window.ts';
import { callFaces } from '../call-faces.ts';
import { callSettings } from '../call-settings.svelte.ts';
import { facesOf } from '../faces-of.ts';
import type { GameCall } from '../game-call.svelte.ts';
import { LINGER_MS } from '../held-call.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import { nextShown, TAKE_OVER_MS } from './shown-face.ts';

/** The browser's own API, which TypeScript doesn't list yet. */
interface PictureWindows {
	requestWindow(options: { width: number; height: number }): Promise<Window>;
}
function pictureWindows(): PictureWindows | undefined {
	if (typeof window === 'undefined') return undefined;
	return (window as Window & { documentPictureInPicture?: PictureWindows })
		.documentPictureInPicture;
}

/** The browser's name for "this tab is being left": Chrome and Edge ask the page for its window. */
const LEAVING = 'enterpictureinpicture' as MediaSessionAction;

/** Has the browser open the window when the person leaves the tab, or not; false where it can't. */
function whenLeaving(open: (() => void) | null): boolean {
	try {
		if (!navigator.mediaSession) return false;
		navigator.mediaSession.setActionHandler(LEAVING, open);
		return true;
	} catch {
		// A browser that doesn't know the action throws.
		return false;
	}
}

/** The window at first, in the pixels the browser asks for; the person can drag it bigger. */
const SIZE = { width: 380, height: 330 };

class CallFloat {
	/** The person can have the window here: a computer's Chrome, Edge or Firefox. */
	readonly possible = !!pictureWindows();
	/** Only a page of its own may open one, not the demo in the Features page's frame. */
	get allowed(): boolean {
		return this.possible && window.top === window;
	}
	/** The browser can open it by itself as the person leaves the tab. */
	readonly opensItself = this.possible && whenLeaving(null);
	#window = $state.raw<Window>();
	#held = $state.raw<GameCall>();
	/** Whose face is in the window, by speaker id; none while nobody else is in the call. */
	#shown = $state<string>();
	/** The call `#shown` is of: speaker ids such as the Storyteller's are the same in every room. */
	#call = $state.raw<VoiceCall>();
	#close: (() => void) | undefined;
	#leaving: ReturnType<typeof setTimeout> | undefined;

	readonly open = $derived(!!this.#window);
	/** The one person whose camera is needed while the app is in the background. */
	readonly showing = $derived(this.#window ? this.#shown : undefined);
	/** The browser opens it once this tab is left, so the cameras wait for it a moment. */
	readonly ready = $derived(
		this.allowed &&
			this.opensItself &&
			callSettings.current.floatOnLeave &&
			this.#held?.call?.status === 'in'
	);

	/** Who the window goes to next, and whether only if they go on talking. */
	readonly #next = $derived.by(() => {
		const call = this.#held?.call;
		if (!call) return { id: this.#shown, wait: false };
		const here = callFaces(facesOf(call), false).map((face) => face.id);
		return nextShown(this.#shown, here, call.speaking);
	});
	// Each apart, so others talking meanwhile never start the wait again.
	readonly #nextId = $derived(this.#next.id);
	readonly #wait = $derived(this.#next.wait);
	#watching = false;

	/** `held` is the call on the screen from now on. Returns what lets go of it. */
	follow(held: GameCall): () => void {
		if (!this.allowed) return () => {};
		this.#watch();
		clearTimeout(this.#leaving);
		const again = this.#window && this.#held !== held;
		this.#held = held;
		// Another room's call starts afresh; the same one on the next screen stays as it was.
		if (this.#call !== held.call) this.#shown = undefined;
		this.#call = held.call;
		if (again) void this.#fill();
		return () => {
			if (this.#held !== held) return;
			// The next screen takes it over, or the person has left the room.
			this.#leaving = setTimeout(() => {
				this.#held = undefined;
				this.close();
			}, LINGER_MS);
		};
	}

	/** Keeps the window on whoever is talking, ends it with the call, and lets the browser open it. */
	#watch(): void {
		if (this.#watching) return;
		this.#watching = true;
		// For as long as the app is open, whichever screen was first.
		$effect.root(() => {
			$effect(() => {
				const id = this.#nextId;
				if (this.#call && !this.#wait) this.#shown = id;
				if (!this.#wait) return;
				const timer = setTimeout(() => (this.#shown = id), TAKE_OVER_MS);
				return () => clearTimeout(timer);
			});
			$effect(() => {
				if (this.#held?.call && !this.#held.call.on) untrack(() => this.close());
			});
			$effect(() => {
				if (!this.ready) return;
				whenLeaving(() => void this.show());
				return () => whenLeaving(null);
			});
		});
	}

	/** Opens the window: from a press, or as the browser asks for it. */
	async show(): Promise<void> {
		if (this.#window || !this.#held) return;
		let opened: Window | undefined;
		try {
			opened = await pictureWindows()?.requestWindow(SIZE);
		} catch (error) {
			// The person, or the browser, said no: nothing opens and the call goes on.
			console.warn('small call window', error);
		}
		if (!opened) return;
		this.#window = opened;
		const undress = dressWindow(opened);
		const gone = () => {
			undress();
			this.#close?.();
			this.#close = undefined;
			if (this.#window === opened) this.#window = undefined;
		};
		opened.addEventListener('pagehide', gone, { once: true });
		await this.#fill();
	}

	close(): void {
		this.#window?.close();
	}

	/** Draws the call of the screen that has it now in the window. */
	async #fill(): Promise<void> {
		const { default: Face } = await import('./FloatedCall.svelte');
		const target = this.#window;
		const held = this.#held;
		if (!target || !held) return;
		this.#close?.();
		const app = mount(Face, { target: target.document.body, props: { held } });
		this.#close = () => void unmount(app);
	}
}

export const callFloat = new CallFloat();
