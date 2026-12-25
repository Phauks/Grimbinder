/** This device's side of a locked call (core/sync/call-locks.ts); the work is in its worker. */
import type { DeviceKeys, LockKind } from '#lib/core/sync/call-locks.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { SCREEN } from '#lib/core/sync/room-voice-pulls.ts';
import LockWorker from './call-lock.worker.ts?worker';
import type { LockJob } from './call-lock.worker.ts';
import type { Sending } from './send-media.ts';

export class CallLock {
	/** Whether this browser can lock what it sends; every current one can. */
	static readonly here = 'RTCRtpScriptTransform' in globalThis;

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
		receiver.transform = this.#does({ way: 'open', kind, speaker });
	}

	#does(job: LockJob): RTCRtpScriptTransform {
		return new RTCRtpScriptTransform(this.#worker, job);
	}

	stop(): void {
		this.#worker.terminate();
	}
}
