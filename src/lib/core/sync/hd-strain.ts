/**
 * Whether making its HD picture is too much for a device, from the browser's counts of what it
 * sends (WebRTC getStats, w3.org/TR/webrtc-stats). HD is about four times the work of the usual
 * large picture (960 by 720 at 30 a second, against 640 by 480 at 15), on top of everything else
 * the call asks of a device.
 */

/** How often the counts are read. */
export const STRAIN_MS = 2000;
/** Strained this many looks in a row before HD goes, so one busy moment changes nothing. */
export const STRAINED_LOOKS = 3;
/** Making pictures for more than this share of the time leaves a device no room for the rest. */
const BUSY = 0.6;

/** One entry of getStats, whose fields a browser may leave out. */
export type SentEntry = { type: string } & Record<string, unknown>;

/** What one look at a sender says. */
export interface SentLook {
	/** Seconds spent making pictures since it began sending; Safari doesn't say. */
	spent?: number;
	/** The browser itself holds the picture back for want of processor (Chrome only). */
	heldBack: boolean;
}

export function sentLook(entries: Iterable<SentEntry>): SentLook | undefined {
	for (const entry of entries) {
		if (entry.type !== 'outbound-rtp') continue;
		const spent = entry.totalEncodeTime;
		return {
			...(typeof spent === 'number' && { spent }),
			heldBack: entry.qualityLimitationReason === 'cpu'
		};
	}
	return undefined;
}

/** Whether the device was too busy between two looks `seconds` apart. */
export function isStrained(before: SentLook, now: SentLook, seconds: number): boolean {
	if (now.heldBack) return true;
	if (now.spent === undefined || before.spent === undefined || seconds <= 0) return false;
	return (now.spent - before.spent) / seconds > BUSY;
}
