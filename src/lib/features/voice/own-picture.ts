/**
 * Sends this device's small picture slower while its owner isn't talking, and faster the moment
 * they are (core/sync/quiet-picture.ts). It only changes the limits of a picture already being
 * sent, so nothing is renegotiated. The large picture is a stream of its own, and keeps its rate.
 */
import {
	pacedLimits,
	paceOf,
	type OwnVoice,
	type PictureLimits,
	type PicturePace
} from '#lib/core/sync/quiet-picture.ts';

type CameraSender = Pick<RTCRtpSender, 'getParameters' | 'setParameters'>;

/**
 * Each small picture's sender, with the steady limits it started with: kept past the screen that
 * changed them, as the call goes on to the next one (held-call.ts). A rejoin brings a new sender.
 */
const paced = new WeakMap<CameraSender, { steady: PictureLimits; pace: PicturePace }>();

export class OwnPicture {
	#busy = false;
	#talkedAt: number | undefined;

	/** Its owner is talking at `now`. */
	talked(now: number): void {
		this.#talkedAt = now;
	}

	/** Brings what `sender` sends in line with `voice` at `now`; safe to call often. */
	async follow(
		sender: CameraSender | undefined,
		voice: Omit<OwnVoice, 'talkedAgo'>,
		now: number
	): Promise<void> {
		if (!sender || this.#busy) return;
		const talkedAgo = this.#talkedAt === undefined ? undefined : now - this.#talkedAt;
		const pace = paceOf({ ...voice, talkedAgo });
		const sent = paced.get(sender);
		if ((sent?.pace ?? 'steady') === pace) return;
		const parameters = sender.getParameters();
		const small = parameters.encodings?.[0];
		// Not agreed with the SFU yet: left as it is.
		if (!small) return;
		const steady = sent?.steady ?? {
			maxBitrate: small.maxBitrate,
			maxFramerate: small.maxFramerate
		};
		Object.assign(small, pacedLimits(steady, pace));
		this.#busy = true;
		try {
			await sender.setParameters(parameters);
			paced.set(sender, { steady, pace });
		} catch {
			// Changed under us, by a rejoin or a camera switch: the next call tries again.
		} finally {
			this.#busy = false;
		}
	}
}
