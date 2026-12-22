/**
 * How much of its camera a device sends while its owner isn't talking. Calls are paid by the data
 * sent to players (voice-limits.ts), and nearly all of it is the small pictures of people who are
 * listening, so a quiet device slows its own small picture and goes back to full on the first word.
 * The device does this alone: nobody asks the room or the SFU for anything.
 */

/** How long after the last word the picture stays full, so a pause for breath doesn't slow it. */
export const QUIET_AFTER_MS = 3000;

/**
 * A quiet picture's share of the full one's data and of its pictures a second. Chrome's VP9 doesn't
 * go much under 30 kbps at 6 pictures a second (measured 2026-12-22), so asking for less saves nothing.
 */
const QUIET = { bitrate: 0.6, framerate: 0.5 } as const;

/** What a device knows of its own voice now. */
export interface OwnVoice {
	/** The call carries voices now; without them (charades) the picture is all there is. */
	carried: boolean;
	/** Its owner signs (their own switch): their hands talk, whatever the microphone hears. */
	signing: boolean;
	/** This device's microphone is on. */
	micOn: boolean;
	/** This device can measure its microphone; a browser may hold that back until a tap. */
	measured: boolean;
	/** How long ago its owner last talked, in ms; none when they haven't. */
	talkedAgo: number | undefined;
}

/** Whether to send the quiet picture. When the device can't tell, the picture stays full. */
export function isQuiet(voice: OwnVoice): boolean {
	if (!voice.carried || voice.signing) return false;
	if (!voice.micOn) return true;
	if (!voice.measured) return false;
	return voice.talkedAgo === undefined || voice.talkedAgo >= QUIET_AFTER_MS;
}

/** The limits of one picture a camera sends. */
export interface PictureLimits {
	maxBitrate?: number;
	maxFramerate?: number;
}

/** `full`'s limits while its owner is quiet; one with no limit keeps none. */
export function quietLimits(full: PictureLimits): PictureLimits {
	return {
		...(full.maxBitrate && { maxBitrate: Math.round(full.maxBitrate * QUIET.bitrate) }),
		...(full.maxFramerate && {
			maxFramerate: Math.max(1, Math.round(full.maxFramerate * QUIET.framerate))
		})
	};
}
