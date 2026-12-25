/**
 * This device's camera as the call sends it: its small picture while it is on, and its large one
 * only while someone shows this face big (`voice-large`; Trevor, 2026-12-23: "Only when
 * enlarged"). Making the large one was most of the work of a camera, and Chrome on Windows gives
 * a picture of its size to the graphics chip.
 *
 * A phone stops the camera while another app is in front (WebKit bug 239849, Mozilla bug 1292500),
 * which left the others looking at its last picture, frozen: they are told, so they see the
 * person's own picture until the camera is back.
 *
 * The large picture goes back from HD to its usual size on a device that can't keep up with it,
 * for the rest of the call (Trevor, 2026-12-24): people look a little softer, and nothing stalls.
 */
import type { Saving } from '#lib/core/sync/call-quality.ts';
import { resizeCamera } from './call-media.ts';
import { fitPictures } from './call-pictures.ts';
import { HdWatch } from './hd-watch.ts';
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
	/** HD was too much for this device in this call. */
	#strained = false;
	readonly #hd = new HdWatch(() => {
		this.#strained = true;
		void this.send();
	});
	/** Tells the room the camera's pictures come, or don't for now. */
	readonly #tell: (coming: boolean) => void;
	/** The camera being sent, and whether the system has stopped its pictures. */
	#watched: MediaStreamTrack | undefined;
	#paused = false;
	/** One change at a time, so the last one asked for is what stays. */
	#turn: Promise<void> = Promise.resolve();

	constructor(
		call: Showing,
		senders: () => readonly RTCRtpSender[],
		largeSent: () => void,
		tell: (coming: boolean) => void
	) {
		this.#call = call;
		this.#senders = senders;
		this.#largeSent = largeSent;
		this.#tell = tell;
	}

	/** What is being sent now that a slow connection could go without. */
	get using(): readonly Saving[] {
		if (this.#call.muted.video) return [];
		return this.#large ? ['large', 'camera'] : ['camera'];
	}

	/** The room wants the large picture too, in HD or not, or no longer (undefined). */
	async showLarge(large: { hd: boolean } | undefined): Promise<void> {
		this.#large = large;
		await this.send();
	}

	/** Sends the camera as it is now, or nothing while it is off. */
	send(): Promise<void> {
		return this.#next(() => this.#send());
	}

	/**
	 * The game gained Pro: a camera that is on grows to HD's size while open. Closing it and
	 * opening it again raced a call that moved at the same moment. Its copies go first, as one
	 * holds the camera to its old size.
	 */
	grow(): Promise<void> {
		return this.#next(async () => {
			const { muted, local } = this.#call;
			const camera = local?.getVideoTracks()[0];
			if (!camera || muted.video) return;
			await sendFrom(this.#senders(), null);
			await resizeCamera(camera, true);
			await this.#send();
		});
	}

	#next(step: () => Promise<void>): Promise<void> {
		const turn = this.#turn.then(step);
		this.#turn = turn.catch(() => {});
		return turn;
	}

	async #send(): Promise<void> {
		const { muted, local } = this.#call;
		const track = (muted.video ? undefined : local?.getVideoTracks()[0]) ?? null;
		const [senders, large] = [this.#senders(), this.#large];
		// Sized first, so a large picture never starts at the last one's size.
		const hd = !!large?.hd && !this.#strained;
		if (track) await fitPictures(senders, track, hd);
		await sendFrom(senders, track, large !== undefined);
		// Out of the call meanwhile: its copy of the camera goes too, or the light stays on.
		if (senders !== this.#senders()) stopCopies(senders);
		else {
			if (track && large) this.#largeSent();
			this.#hd.follow(track && hd ? senders.at(-1) : undefined);
			this.#watch(track ?? undefined);
		}
	}

	/** In the call, or in it again: the room takes the camera to be coming until told otherwise. */
	joined(): void {
		this.#paused = false;
		const { muted, local } = this.#call;
		this.#watch(muted.video ? undefined : local?.getVideoTracks()[0]);
		this.#follow();
	}

	#watch(track: MediaStreamTrack | undefined): void {
		if (track === this.#watched) return;
		this.#watched = track;
		for (const change of ['mute', 'unmute', 'ended'])
			track?.addEventListener(change, () => {
				if (track === this.#watched) this.#follow();
			});
		// Another camera in place of one that was stopped: its pictures come.
		if (this.#paused && track) this.#tell(true);
		this.#paused = false;
	}

	#follow(): void {
		const track = this.#watched;
		const paused = !!track && (track.muted || track.readyState === 'ended');
		if (paused === this.#paused) return;
		this.#paused = paused;
		this.#tell(!paused);
	}

	/** Out of the call: the next one starts small. */
	stop(): void {
		this.#large = undefined;
		this.#strained = false;
		this.#hd.follow(undefined);
		this.#watched = undefined;
		this.#paused = false;
	}
}
