/**
 * How loud each voice in a call is, from the browser's own counts of what it plays (WebRTC
 * getStats: `totalAudioEnergy` over `totalSamplesDuration`, w3.org/TR/webrtc-stats). The browser
 * keeps them anyway, so listening to 15 voices costs next to nothing, where an audio graph for
 * each took about an eighth of a voice call's work (measured in Chromium, 2026-12-24). The level
 * voices could carry themselves (RFC 6464) is no use here: Cloudflare's call service drops it
 * (tried on it the same day).
 */

/** One entry of getStats, whose fields a browser may leave out. */
export type SoundEntry = { type: string } & Record<string, unknown>;

/** What has been heard of one voice so far. */
export interface Heard {
	energy: number;
	seconds: number;
}

/** What has been heard of each voice, by the id of its track. */
export function heardVoices(entries: Iterable<SoundEntry>): Map<string, Heard> {
	const heard = new Map<string, Heard>();
	for (const { type, kind, trackIdentifier, ...entry } of entries) {
		if (type !== 'inbound-rtp' || kind !== 'audio' || typeof trackIdentifier !== 'string') continue;
		const { totalAudioEnergy: energy, totalSamplesDuration: seconds } = entry;
		if (typeof energy === 'number' && typeof seconds === 'number')
			heard.set(trackIdentifier, { energy, seconds });
	}
	return heard;
}

/** The loudness of a voice between two looks, as the root mean square of its samples. */
export function loudnessBetween(before: Heard | undefined, now: Heard): number {
	const seconds = now.seconds - (before?.seconds ?? now.seconds);
	return before && seconds > 0 ? Math.sqrt(Math.max(0, now.energy - before.energy) / seconds) : 0;
}
