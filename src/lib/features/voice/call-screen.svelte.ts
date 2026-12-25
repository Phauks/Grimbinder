/**
 * The shared screen of a call on this device (core/sync/room-screens.ts): whose it is, their
 * picture, and this device's own while it shares.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import type { ModerationClientMessage } from '#lib/core/sync/room-voice-moderation.ts';
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';

/**
 * What a shared screen may use: sharp enough to read, at five pictures a second. Its cost
 * is what each person watching receives, about 125 kbps while it is still and at most this while it
 * moves (measured 2026-12-24, 1080p in Chromium).
 */
export const SCREEN_PICTURE = { maxBitrate: 400_000, maxFramerate: 5 } as const;

/** What the browser's own picker is asked for: never this tab, which could show the grimoire. */
const ASKED = {
	video: {
		width: { max: 1920 },
		height: { max: 1080 },
		frameRate: { max: SCREEN_PICTURE.maxFramerate }
	},
	audio: false,
	selfBrowserSurface: 'exclude'
} satisfies DisplayMediaStreamOptions & { selfBrowserSurface: string };

/**
 * Whether this browser can share a screen. None on a phone or tablet can (iOS has no
 * getDisplayMedia, and Chrome on Android refuses it: caniuse.com/mdn-api_mediadevices_getdisplaymedia).
 */
export function screensHere(): boolean {
	if (typeof navigator === 'undefined' || !navigator.mediaDevices) return false;
	return 'getDisplayMedia' in navigator.mediaDevices && !/Android/i.test(navigator.userAgent);
}

type ScreenView = Pick<
	Extract<VoiceServerMessage, { type: 'voice-view' }>,
	'screens' | 'mayShare' | 'screen' | 'you'
>;

/** What of the call it needs. */
export interface ScreenCall {
	send(message: VoiceClientMessage | ModerationClientMessage): void;
	/** Whoever runs the room acts on someone else's screen here; none on any other device. */
	control?: (message: VoiceClientMessage) => void;
	/** This device shows the board instead, so it needs no picture; or the screen again. */
	unseen: { screenAway(away: boolean): void };
}

export class CallScreen {
	/** The room lets people share screens (Room Settings). */
	allowed = $state(false);
	/** This device may share now: allowed, and it may be seen or heard in the call. */
	may = $state(false);
	/** Whose screen this device sees, by speaker id, its own included. */
	who = $state<string>();
	/** This device's own screen, while it shares. */
	own = $state.raw<MediaStream>();
	/** This device shows the board instead of the shared screen. */
	away = $state(false);
	/**
	 * The board's middle needs its person now (a vote, what the Storyteller gave them), so the
	 * board shows until that is done.
	 */
	busy = $state(false);
	/** Where Full screen opens it on this device (ScreenStage). */
	stage = $state.raw<HTMLElement>();
	/** This device reported the screen it sees to the Storyteller. */
	reported = $state(false);
	/** The place held for the screen on the call's connection, while this device sends in the call. */
	sender: RTCRtpSender | undefined;
	#arrived = $state.raw<{ mid: string; stream: MediaStream }>();
	/** The room has said that this device's screen is the shared one. */
	#confirmed = false;
	readonly #call: ScreenCall;

	constructor(call: ScreenCall) {
		this.#call = call;
	}

	/** The picture to show: another person's as it arrives, or this device's own. */
	get picture(): MediaStream | undefined {
		return this.own ?? this.#arrived?.stream;
	}

	/** Someone's screen shows on this device now, over the board or in its middle. */
	get shown(): boolean {
		return this.who !== undefined && !this.away && !this.busy;
	}

	/** Shows the board (`away`) instead of the shared screen, or the screen again. */
	leave(away: boolean): void {
		this.away = away;
		this.#call.unseen.screenAway(away);
	}

	/** This device runs the room, so it may stop anyone's screen. */
	get runs(): boolean {
		return this.#call.control !== undefined;
	}

	/** Stops the shared screen, someone else's, for everyone. */
	stopTheirs(): void {
		if (this.who) this.#call.control?.({ type: 'voice-screen', on: false, member: this.who });
	}

	/** Reports the shared screen to the Storyteller, once each time someone shares one. */
	report(): void {
		if (!this.who || this.reported) return;
		this.reported = true;
		this.#call.send({ type: 'voice-camera-report', member: this.who, screen: true });
	}

	/** Asks which screen, window or tab, and shares it. Choosing none in the picker shares none. */
	async share(): Promise<void> {
		if (this.own) return;
		let stream: MediaStream;
		try {
			stream = await navigator.mediaDevices.getDisplayMedia(ASKED);
		} catch (error) {
			if (error instanceof DOMException && error.name === 'NotAllowedError') return;
			throw error;
		}
		const [track] = stream.getVideoTracks();
		// Night fell, or someone else started, while they were choosing.
		if (!this.may || this.who || !this.sender) return track.stop();
		// Text stays sharp, at the cost of pictures a second.
		track.contentHint = 'detail';
		// The browser's own Stop sharing, or the window closed.
		track.addEventListener('ended', () => {
			if (this.own === stream) this.stop();
		});
		this.own = stream;
		await this.sender.replaceTrack(track);
		this.#call.send({ type: 'voice-screen', on: true });
	}

	/** Stops sharing this device's screen. */
	stop(): void {
		if (!this.own) return;
		this.#end();
		this.#call.send({ type: 'voice-screen', on: false });
	}

	/** What the room says of shared screens. */
	told(view: ScreenView): void {
		this.allowed = view.screens === true;
		this.may = view.mayShare === true;
		if (view.screen !== this.who) {
			this.who = view.screen;
			this.reported = false;
			if (this.away) this.leave(false);
		}
		const mine = this.own !== undefined && view.screen === view.you;
		if (mine) this.#confirmed = true;
		// Stopped by whoever runs the room, night fell or this person moved: capturing ends too.
		else if (this.#confirmed) {
			this.#end();
			toast(t('voice.screen.stopped'));
		}
	}

	/** The room refused this device's screen: someone else's came first. */
	refused(): void {
		this.#end();
	}

	arrived(mid: string, stream: MediaStream): void {
		this.#arrived = { mid, stream };
	}

	closed(mids: readonly string[]): void {
		if (this.#arrived && mids.includes(this.#arrived.mid)) this.#arrived = undefined;
	}

	/**
	 * The connection closed, so this device's own screen ends, also when the call comes back by
	 * itself: other people may be here by then.
	 */
	dropped(): void {
		this.#arrived = undefined;
		if (this.own) {
			this.#end();
			toast(t('voice.screen.stopped'));
		}
		this.sender = undefined;
	}

	#end(): void {
		const own = this.own;
		this.own = undefined;
		this.#confirmed = false;
		for (const track of own?.getTracks() ?? []) track.stop();
		void this.sender?.replaceTrack(null).catch((error) => console.warn('screen', error));
	}
}
