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
 * The large picture goes down a size on a device that can't keep up with it, for the rest of the
 * call (Trevor, 2026-12-24): people look a little softer, and nothing stalls. 1080 lines are only
 * tried once 720 were easy (hd-watch.ts), so a device that can't say how busy it is stays at 720.
 */
import type { Saving } from '#lib/core/sync/call-quality.ts';
import { smaller } from '#lib/core/sync/hd-strain.ts';
import type { Lines } from '#lib/core/sync/call-upload.ts';
import { resizeCamera } from './call-media.ts';
import { callSettings } from './call-settings.svelte.ts';
import { fitPictures } from './call-pictures.ts';
import { HdWatch } from './hd-watch.ts';
import { sendFrom, stopCopies } from './send-media.ts';

/** What it needs of the call (VoiceCall). */
interface Showing {
	readonly muted: { readonly video: boolean };
	readonly local: MediaStream | undefined;
}

/** The most lines a camera gives, held upright or not; endless when it doesn't say. */
function linesOf(camera: MediaTrackCapabilities | MediaTrackSettings = {}): number {
	const most = (side?: number | ULongRange): number =>
		(typeof side === 'object' ? side.max : side) ?? Infinity;
	return Math.min(most(camera.width), most(camera.height));
}

export class SentCamera {
	readonly #call: Showing;
	readonly #senders: () => readonly RTCRtpSender[];
	/** The large picture is being sent, as the room asked. */
	readonly #largeSent: () => void;
	/** The most lines the room wants of it; undefined while nobody shows it. */
	#large: Lines | undefined;
	/** The most this device and its camera can do, as found in this call. */
	#limit: Lines = 1080;
	/** 720 lines left it room for more. */
	#easy = false;
	/** The size the open camera was last changed to for 1080 lines, or back. */
	#sized: { camera: MediaStreamTrack; lines: Lines } | undefined;
	readonly #hd = new HdWatch({
		strained: () => {
			this.#limit = smaller(this.lines ?? 480);
			void this.send();
		},
		easy: () => {
			if (this.#easy || !this.#large || this.#large <= 720) return;
			this.#easy = true;
			void this.send();
		}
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

	/** The lines of its large picture now; undefined while it sends none. */
	get lines(): Lines | undefined {
		if (!this.#large) return undefined;
		// Blurring a picture that size is more work than sending it, and part of one is seldom as sharp.
		const { blur, centre } = callSettings.current;
		const most = this.#easy && !blur && !centre ? this.#limit : 720;
		return Math.min(this.#large, this.#limit, most) as Lines;
	}

	/** The room wants the large picture too, of at most this many lines, or no longer. */
	async showLarge(large: Lines | undefined): Promise<void> {
		this.#large = large;
		await this.send();
	}

	/** Sends the camera as it is now, or nothing while it is off. */
	send(): Promise<void> {
		return this.#next(() => this.#send());
	}

	/**
	 * The game gained Pro, or a computer to run on: a camera that is on grows while open. Closing it and
	 * opening it again raced a call that moved at the same moment. Its copies go first, as one
	 * holds the camera to its old size.
	 */
	grow(): Promise<void> {
		return this.#next(async () => {
			const { muted, local } = this.#call;
			const camera = local?.getVideoTracks()[0];
			if (!camera || muted.video) return;
			await sendFrom(this.#senders(), null);
			await resizeCamera(camera, 720);
			this.#sized = undefined;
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
		if (track) await this.#resize(senders, track);
		// Sized first, so a large picture never starts at the last one's size.
		const lines = this.lines;
		if (track) await fitPictures(senders, track, lines);
		await sendFrom(senders, track, large !== undefined);
		// Out of the call meanwhile: its copy of the camera goes too, or the light stays on.
		if (senders !== this.#senders()) stopCopies(senders);
		else {
			if (track && large) this.#largeSent();
			this.#hd.follow(track && lines && lines > 480 ? senders.at(-1) : undefined, lines);
			this.#watch(track ?? undefined);
		}
	}

	/**
	 * Opens the camera up for 1080 lines, or back down once that was too much. The large picture
	 * stops meanwhile, as its copy holds the camera to its old size. So does another page with the
	 * same camera open, and then the camera goes back as it was.
	 */
	async #resize(senders: readonly RTCRtpSender[], camera: MediaStreamTrack): Promise<void> {
		const was = this.#sized?.camera === camera ? this.#sized.lines : 720;
		const wanted = this.lines === 1080 ? 1080 : this.#limit < 1080 ? 720 : was;
		if (wanted === was) return;
		// A camera of 720 lines: more data for the same picture is all that 1080 would give.
		if (wanted === 1080 && linesOf(camera.getCapabilities?.()) <= 720) {
			this.#limit = 720;
			return;
		}
		await sendFrom(senders, camera);
		await resizeCamera(camera, wanted);
		this.#sized = { camera, lines: wanted };
		if (wanted === 720 || linesOf(camera.getSettings()) > 720) return;
		// It said it could and can't: back as it was, or its shape would stay changed.
		this.#limit = 720;
		await resizeCamera(camera, 720);
		this.#sized = undefined;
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
		this.#limit = 1080;
		this.#easy = false;
		this.#sized = undefined;
		this.#hd.follow(undefined);
		this.#watched = undefined;
		this.#paused = false;
	}
}
