/**
 * This device's voice as the call sends it: the microphone with its noise removed
 * (voice-cleaner.ts), or nothing at all while it is off.
 */
import { sendFrom } from './send-media.ts';
import { VoiceCleaner } from './voice-cleaner.ts';

/** What it needs of the call (VoiceCall). */
interface Speaking {
	readonly muted: { readonly audio: boolean };
	readonly local: MediaStream | undefined;
}

export class SentVoice {
	/** What is sent; none while nothing is. */
	stream = $state.raw<MediaStream>();
	readonly #call: Speaking;
	readonly #senders: () => readonly RTCRtpSender[];
	readonly #changed: (voice: MediaStream | undefined) => void;
	readonly #cleaner = new VoiceCleaner(() => void this.send());
	/** One change at a time, so the last one asked for is what stays. */
	#turn: Promise<void> = Promise.resolve();

	/** `changed` hears each new `stream`. */
	constructor(
		call: Speaking,
		senders: () => readonly RTCRtpSender[],
		changed: (voice: MediaStream | undefined) => void = () => {}
	) {
		this.#changed = changed;
		this.#call = call;
		this.#senders = senders;
	}

	/** The microphone's own track; none while it is off, or out of the call. */
	get #mic(): MediaStreamTrack | undefined {
		return this.#call.muted.audio ? undefined : this.#call.local?.getAudioTracks()[0];
	}

	/** Sends the microphone as it is now. */
	send(): Promise<void> {
		const turn = this.#turn.then(() => this.#send());
		this.#turn = turn.catch(() => {});
		return turn;
	}

	async #send(): Promise<void> {
		const mic = this.#mic;
		if (!mic) this.#cleaner.stop();
		const track = mic ? await this.#cleaner.clean(mic) : null;
		// Turned off, changed or out of the call meanwhile: what did that sends again if it must.
		if (this.#mic !== mic) return this.#cleaner.stop();
		await sendFrom(this.#senders(), track);
		if (this.stream?.getAudioTracks()[0] !== (track ?? undefined))
			this.#is(track ? new MediaStream([track]) : undefined);
	}

	/** Out of the call. */
	stop(): void {
		this.#cleaner.stop();
		this.#is(undefined);
	}

	#is(stream: MediaStream | undefined): void {
		this.stream = stream;
		this.#changed(stream);
	}
}
