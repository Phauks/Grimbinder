/** This device's side of a locked call (core/sync/call-locks.ts); the work is in its worker. */
import type { DeviceKeys, LockKind } from '#lib/core/sync/call-locks.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { SCREEN } from '#lib/core/sync/room-voice-pulls.ts';
import LockWorker from './call-lock.worker.ts?worker';
import type { LockJob, OldWork } from './call-lock.worker.ts';
import type { Sending } from './send-media.ts';

interface OldReceiver {
	createEncodedStreams(): Pick<OldWork, 'readable' | 'writable'>;
}

export class CallLock {
	/** Whether this browser can lock what it sends; every current one can. */
	static readonly here = 'RTCRtpScriptTransform' in globalThis;
	/**
	 * Whether it can open what others lock. OBS before version 33 has Chrome 127, which only has
	 * the older way that Chrome 141 replaced
	 * (developer.mozilla.org/docs/Web/API/RTCRtpReceiver/createEncodedStreams).
	 */
	static readonly opens =
		CallLock.here || 'createEncodedStreams' in (globalThis.RTCRtpReceiver?.prototype ?? {});
	/** What a connection that only opens needs for that. */
	static readonly connection: RTCConfiguration = CallLock.here
		? {}
		: ({ encodedInsertableStreams: true } as RTCConfiguration);

	readonly #worker = new LockWorker();

	/** The keys this device may use from now on, in place of the ones it had. */
	keys(keys: DeviceKeys): void {
		this.#worker.postMessage(keys);
	}

	/** Locks all that a device sends, from before it sends anything. */
	lock({ senders, screen }: Pick<Sending, 'senders' | 'screen'>): void {
		const all: Record<LockKind, RTCRtpSender[]> = { ...senders, screen: screen ? [screen] : [] };
		// Each sender has a number of its own, as the camera's two pictures share a key.
		for (const [kind, sent] of Object.entries(all) as [LockKind, RTCRtpSender[]][])
			sent.forEach(
				(sender, stream) => (sender.transform = this.#does({ way: 'lock', kind, stream }))
			);
	}

	/** Opens the `track` of `speaker` that comes to `receiver`. */
	open(
		receiver: RTCRtpReceiver,
		{ speaker, track }: { speaker: string; track: string },
		media: MediaKind
	): void {
		const kind = track === SCREEN ? SCREEN : media;
		const job: LockJob = { way: 'open', kind, speaker };
		if (CallLock.here) receiver.transform = this.#does(job);
		else {
			const { readable, writable } = (receiver as unknown as OldReceiver).createEncodedStreams();
			const work: OldWork = { job, readable, writable };
			this.#worker.postMessage(work, [readable, writable]);
		}
	}

	#does(job: LockJob): RTCRtpScriptTransform {
		return new RTCRtpScriptTransform(this.#worker, job);
	}

	stop(): void {
		this.#worker.terminate();
	}
}
