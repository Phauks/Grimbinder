/** This device's side of a locked call (core/sync/call-locks.ts); the work is in its worker. */
import type { DeviceKeys } from '#lib/core/sync/call-locks.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import LockWorker from './call-lock.worker.ts?worker';
import type { LockJob } from './call-lock.worker.ts';
import type { Senders } from './send-media.ts';

export class CallLock {
	/** Whether this browser can lock what it sends; every current one can. */
	static readonly here = 'RTCRtpScriptTransform' in globalThis;

	readonly #worker = new LockWorker();

	/** The keys this device may use from now on, in place of the ones it had. */
	keys(keys: DeviceKeys): void {
		this.#worker.postMessage(keys);
	}

	/** Locks all that `senders` send, from before they send anything. */
	lock({ audio, video }: Senders): void {
		// Each sender has a number of its own, as the camera's two pictures share a key.
		for (const [kind, senders] of [['audio', audio] as const, ['video', video] as const])
			senders.forEach(
				(sender, stream) => (sender.transform = this.#does({ way: 'lock', kind, stream }))
			);
	}

	/** Opens what `speaker` sends to `receiver`. */
	open(receiver: RTCRtpReceiver, speaker: string, kind: MediaKind): void {
		receiver.transform = this.#does({ way: 'open', kind, speaker });
	}

	#does(job: LockJob): RTCRtpScriptTransform {
		return new RTCRtpScriptTransform(this.#worker, job);
	}

	stop(): void {
		this.#worker.terminate();
	}
}
