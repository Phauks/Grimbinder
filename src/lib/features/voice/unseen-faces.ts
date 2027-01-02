/**
 * Faces this device can't see now (Trevor, 2026-12-18: "I wanna reduce that"): the room sends
 * no camera of theirs (room-voice-pulls.ts `Unseen`), only their voice.
 */
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';

/** How long the faces a phone can't see must stay so before the room is told. */
const UNSEEN_MS = 600;

export class UnseenFaces {
	#away = false;
	#slow = false;
	/** Whose face the small call window shows, over the other tabs (float/call-float.svelte.ts). */
	#floating: string | undefined;
	/** That window opens by itself once this tab is left. */
	#opening = false;
	#offScreen: string[] = [];
	#noScreen = false;
	/** No page here has a place for the shared screen (a voice channel's call goes on on every one). */
	#noStage = false;
	/** Another page is open than the one with the faces and the screen (the Room's call goes on). */
	#elsewhere = false;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#said = '';
	/** Tells the room, when this device is in the call. */
	readonly #tell: (message: VoiceClientMessage) => void;
	readonly #inCall: () => boolean;
	/** This browser can show cameras; one that can't is sent none. */
	readonly #cameras: boolean;

	constructor(
		tell: (message: VoiceClientMessage) => void,
		inCall: () => boolean,
		cameras: boolean
	) {
		this.#tell = tell;
		this.#inCall = inCall;
		this.#cameras = cameras;
	}

	/** The app went to the background, or came back: no cameras at all while away. */
	away(away: boolean): void {
		if (this.#away === away) return;
		this.#away = away;
		// Away at once, unless the small window is about to show someone; back after a moment, so a
		// quick look elsewhere doesn't churn.
		this.#update(away && !this.#opening ? 0 : UNSEEN_MS);
	}

	/** Another page is open, which shows nobody, or the call's own screen is back. */
	elsewhere(elsewhere: boolean): void {
		if (this.#elsewhere === elsewhere) return;
		this.#elsewhere = elsewhere;
		this.#update(UNSEEN_MS);
	}

	/** The small call window shows `speaker` now, or nobody; it is `opening` when this tab is left. */
	floating(speaker: string | undefined, opening: boolean): void {
		this.#opening = opening;
		if (this.#floating === speaker) return;
		this.#floating = speaker;
		this.#update(0);
	}

	/** This device's connection is too slow for anyone's camera (call-watch.svelte.ts). */
	slow(slow: boolean): void {
		if (this.#slow === slow) return;
		this.#slow = slow;
		this.#update(0);
	}

	/** `speaker`'s face scrolled into view here, or out of it. */
	seen(speaker: string, visible: boolean): void {
		const others = this.#offScreen.filter((id) => id !== speaker);
		this.#offScreen = visible ? others : [...others, speaker];
		this.#update(UNSEEN_MS);
	}

	/** The shared screen is put away here for the board, or shown again. */
	screenAway(away: boolean): void {
		if (this.#noScreen === away) return;
		this.#noScreen = away;
		this.#update(0);
	}

	/** Nothing on this page would show a shared screen, or something would again. */
	screenHidden(hidden: boolean): void {
		if (this.#noStage === hidden) return;
		this.#noStage = hidden;
		this.#update(UNSEEN_MS);
	}

	/** The room knows nothing of this device's new session: told again. */
	joined(): void {
		this.#said = '';
		this.#update(0);
	}

	#update(after: number): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			if (!this.#inCall()) return;
			const message = this.#unseen();
			const said = JSON.stringify(message);
			if (said === this.#said) return;
			this.#said = said;
			this.#tell(message);
		}, after);
	}

	#unseen(): VoiceClientMessage {
		// Too slow for anyone's camera, the small window's too.
		const but = this.#slow ? undefined : this.#floating;
		if (!this.#cameras) return { type: 'voice-unseen', all: true };
		if (this.#away || this.#elsewhere)
			return { type: 'voice-unseen', all: true, ...(but && { but }) };
		return {
			type: 'voice-unseen',
			speakers: this.#offScreen.filter((id) => id !== but).sort(),
			...(this.#slow && { faces: true }),
			...((this.#noScreen || this.#noStage) && { screen: true })
		};
	}
}
