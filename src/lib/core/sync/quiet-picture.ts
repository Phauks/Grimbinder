/**
 * How much of its camera a device sends, by whether its owner is talking. Calls are paid by the
 * data sent to players (voice-limits.ts), and nearly all of it is the small pictures of people who
 * are listening, so a quiet device slows its own small picture, and speeds it up on the first word
 * so the talking face moves smoothly (Trevor, 2026-12-26: "raise talking to 24").
 * The device does this alone: nobody asks the room or the SFU for anything.
 */

/** How long after the last word a picture stays fast, so a pause for breath doesn't slow it. */
export const QUIET_AFTER_MS = 3000;

/**
 * A pace's share of the steady picture's data and of its pictures a second.
 * Quiet: Chrome's VP9 doesn't go much under 30 kbps at 6 pictures a second (measured 2026-12-22),
 * so asking for less saves nothing. Talking: twice the pictures needs 1.4 times the data to look
 * as sharp (VP9 at 240 by 180, three recorded talking heads, measured 2026-12-26).
 */
const PACES = {
	quiet: { bitrate: 0.6, framerate: 0.5 },
	steady: { bitrate: 1, framerate: 1 },
	talking: { bitrate: 1.4, framerate: 2 }
} as const;

/** `steady` is for a device that can't tell whether its owner talks. */
export type PicturePace = keyof typeof PACES;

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

/** How fast to send the picture. When the device can't tell, it stays steady. */
export function paceOf(voice: OwnVoice): PicturePace {
	if (voice.signing) return 'talking';
	if (!voice.carried) return 'steady';
	if (!voice.micOn) return 'quiet';
	if (!voice.measured) return 'steady';
	return voice.talkedAgo !== undefined && voice.talkedAgo < QUIET_AFTER_MS ? 'talking' : 'quiet';
}

/** The limits of one picture a camera sends. */
export interface PictureLimits {
	maxBitrate?: number;
	maxFramerate?: number;
}

/** `steady`'s limits at `pace`; one with no limit keeps none. */
export function pacedLimits(steady: PictureLimits, pace: PicturePace): PictureLimits {
	const share = PACES[pace];
	return {
		...(steady.maxBitrate && { maxBitrate: Math.round(steady.maxBitrate * share.bitrate) }),
		...(steady.maxFramerate && {
			maxFramerate: Math.max(1, Math.round(steady.maxFramerate * share.framerate))
		})
	};
}

/** The most pictures a second any pace asks of `steady`, which the camera must then give. */
export function fastestFramerate(steady: number): number {
	return Math.round(steady * PACES.talking.framerate);
}
