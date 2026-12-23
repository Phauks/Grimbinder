/**
 * This device's camera as the call sends it: its small picture while it is on, and its large one
 * only while someone shows this face big (`voice-large`; Trevor, 2026-12-23: "Only when
 * enlarged"). Making the large one was most of the work of a camera, and Chrome on Windows gives
 * a picture of its size to the graphics chip.
 */
import { fitPictures } from './call-pictures.ts';
import { sendFrom, stopCopies } from './send-media.ts';

/** What it needs of the call (VoiceCall). */
interface Showing {
	readonly muted: { readonly video: boolean };
	readonly local: MediaStream | undefined;
}

export class SentCamera {
	readonly #call: Showing;
	readonly #senders: () => readonly RTCRtpSender[];
	/** The large picture is being sent, as the room asked. */
	readonly #largeSent: () => void;
	#large: { hd: boolean } | undefined;
	/** One change at a time, so the last one asked for is what stays. */
	#turn: Promise<void> = Promise.resolve();

	constructor(call: Showing, senders: () => readonly RTCRtpSender[], largeSent: () => void) {
		this.#call = call;
		this.#senders = senders;
		this.#largeSent = largeSent;
	}

	/** The room wants the large picture too, in HD or not, or no longer (undefined). */
	async showLarge(large: { hd: boolean } | undefined): Promise<void> {
		this.#large = large;
		await this.send();
	}

	/** Sends the camera as it is now, or nothing while it is off. */
	send(): Promise<void> {
		const turn = this.#turn.then(() => this.#send());
		this.#turn = turn.catch(() => {});
		return turn;
	}

	async #send(): Promise<void> {
		const { muted, local } = this.#call;
		const track = (muted.video ? undefined : local?.getVideoTracks()[0]) ?? null;
		const [senders, large] = [this.#senders(), this.#large];
		// Sized first, so a large picture never starts at the last one's size.
		if (track) await fitPictures(senders, track, large?.hd);
		await sendFrom(senders, track, large !== undefined);
		// Out of the call meanwhile: its copy of the camera goes too, or the light stays on.
		if (senders !== this.#senders()) stopCopies(senders);
		else if (track && large) this.#largeSent();
	}

	/** Out of the call: the next one starts small. */
	stop(): void {
		this.#large = undefined;
	}
}
