/**
 * Films this device's own camera while its owner talks, for a recorded game they agreed to be
 * filmed in (core/record/camera-clips.ts), and sends each clip when it ends. The room says
 * whether this person is filmed; the device only decides when, from its own microphone.
 */
import {
	CLIP_BITS_PER_SECOND,
	CLIP_ENDED_HEADER,
	cameraStep,
	clipType,
	type CameraMoment
} from '#lib/core/record/camera-clips.ts';
import { LISTEN_KEY_HEADER } from '#lib/core/record/recording.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/** The first kind of file this browser can film: WebM, or MP4 on iOS before 18.4. */
const FILM_AS = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export function filmType(): string | undefined {
	if (typeof MediaRecorder === 'undefined') return undefined;
	return FILM_AS.find((type) => MediaRecorder.isTypeSupported(type));
}

/** What the recorder needs to know each moment. */
export interface CameraNow extends Omit<CameraMoment, 'filmingSince'> {
	/** This device's camera, while it is on. */
	track: MediaStreamTrack | undefined;
	/** The recording and this device's listen key for it. */
	recording: { id: string; key: string } | undefined;
}

type Send = (url: string, init: RequestInit) => Promise<Response>;

const send: Send = (url, init) =>
	fetchWithTimeout(url, { ...init, timeoutMs: SLOW_FETCH_TIMEOUT_MS });

export class CameraRecorder {
	#filming:
		{ recorder: MediaRecorder; since: number; recording: { id: string; key: string } } | undefined;
	readonly #send: Send;

	constructor(sender: Send = send) {
		this.#send = sender;
	}

	/** Starts or ends a clip as `now` says; safe to call often. */
	follow(now: CameraNow): void {
		const filmingSince = this.#filming?.since;
		const camera = now.track?.readyState === 'live' ? now.track : undefined;
		const step = cameraStep({
			...now,
			cameraOn: now.cameraOn && !!camera,
			recorded: now.recorded && !!now.recording,
			filmingSince
		});
		if (step === 'stop') this.stop();
		if (step === 'start' && camera && now.recording) this.#start(camera, now.recording, now.now);
	}

	/** Ends the clip being filmed, if one is, and sends it. */
	stop(): void {
		const filming = this.#filming;
		this.#filming = undefined;
		if (filming && filming.recorder.state !== 'inactive') filming.recorder.stop();
	}

	#start(track: MediaStreamTrack, recording: { id: string; key: string }, since: number): void {
		const mimeType = filmType();
		if (!mimeType) return;
		let recorder: MediaRecorder;
		try {
			recorder = new MediaRecorder(new MediaStream([track]), {
				mimeType,
				videoBitsPerSecond: CLIP_BITS_PER_SECOND
			});
		} catch {
			return;
		}
		const parts: Blob[] = [];
		recorder.ondataavailable = (event) => {
			if (event.data.size) parts.push(event.data);
		};
		recorder.onstop = () => {
			const ended = Date.now();
			const blob = new Blob(parts, { type: mimeType });
			if (blob.size) void this.#upload(recording, since, ended, blob);
		};
		recorder.start();
		this.#filming = { recorder, since, recording };
	}

	/** Sends one clip; a clip the room no longer takes (its owner said no since) is dropped. */
	async #upload(
		recording: { id: string; key: string },
		startedAt: number,
		endedAt: number,
		clip: Blob
	): Promise<void> {
		const type = clipType(clip.type);
		if (!type) return;
		try {
			await this.#send(`/api/recordings/${recording.id}/cameras/${startedAt}`, {
				method: 'PUT',
				body: clip,
				headers: {
					'Content-Type': type,
					[LISTEN_KEY_HEADER]: recording.key,
					[CLIP_ENDED_HEADER]: String(endedAt)
				}
			});
		} catch {
			// Offline or slow: this clip is lost, the next is tried afresh.
		}
	}
}
