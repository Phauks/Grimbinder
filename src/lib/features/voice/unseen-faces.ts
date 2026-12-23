/**
 * Faces this device can't see now (Trevor, 2026-12-18: "I wanna reduce that"): the room sends
 * no camera of theirs (room-voice-pulls.ts `Unseen`), only their voice.
 */
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';

/** How long the faces a phone can't see must stay so before the room is told. */
const UNSEEN_MS = 600;

export class UnseenFaces {
	#away = false;
	#offScreen: string[] = [];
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
		// Away at once; back after a moment, so a quick look elsewhere doesn't churn.
		this.#update(away ? 0 : UNSEEN_MS);
	}

	/** `speaker`'s face scrolled into view here, or out of it. */
	seen(speaker: string, visible: boolean): void {
		const others = this.#offScreen.filter((id) => id !== speaker);
		this.#offScreen = visible ? others : [...others, speaker];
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
			const message: VoiceClientMessage =
				this.#away || !this.#cameras
					? { type: 'voice-unseen', all: true }
					: { type: 'voice-unseen', speakers: [...this.#offScreen].sort() };
			const said = JSON.stringify(message);
			if (said === this.#said) return;
			this.#said = said;
			this.#tell(message);
		}, after);
	}
}
