/**
 * Sends this device's small picture slower while its owner isn't talking, and at full the moment
 * they are (core/sync/quiet-picture.ts). It only changes the limits of a picture already being
 * sent, so nothing is renegotiated. The large picture, for whoever shows this face big, stays full.
 */
import {
	isQuiet,
	quietLimits,
	type OwnVoice,
	type PictureLimits
} from '#lib/core/sync/quiet-picture.ts';
import { LAYERS } from '#lib/core/sync/room-voice-pulls.ts';

type CameraSender = Pick<RTCRtpSender, 'getParameters' | 'setParameters'>;

export class OwnPicture {
	/** The camera's sender now, with the full limits it started with; a rejoin brings a new one. */
	#sent: { sender: CameraSender; full: PictureLimits; quiet: boolean } | undefined;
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
		const quiet = isQuiet({ ...voice, talkedAgo });
		const sent = this.#sent?.sender === sender ? this.#sent : undefined;
		if ((sent?.quiet ?? false) === quiet) return;
		const parameters = sender.getParameters();
		const small = parameters.encodings?.find((encoding) => encoding.rid === LAYERS.small);
		// Not agreed with the SFU yet, or a browser that sends one picture: left as it is.
		if (!small) return;
		const full = sent?.full ?? {
			maxBitrate: small.maxBitrate,
			maxFramerate: small.maxFramerate
		};
		Object.assign(small, quiet ? quietLimits(full) : full);
		this.#busy = true;
		try {
			await sender.setParameters(parameters);
			this.#sent = { sender, full, quiet };
		} catch {
			// Changed under us, by a rejoin or a camera switch: the next call tries again.
		} finally {
			this.#busy = false;
		}
	}
}
