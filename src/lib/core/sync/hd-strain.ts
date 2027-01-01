/**
 * Whether making its large picture is too much for a device, or whether it has room for a larger
 * one, from the browser's counts of what it sends (WebRTC getStats, w3.org/TR/webrtc-stats). A
 * picture of 720 lines is about four times the work of the usual 480 (960 by 720 at 30 a second,
 * against 640 by 480 at 15), and one of 1080 twice that again, on top of everything else the
 * call asks of a device.
 */
import type { Lines } from './call-upload.ts';

/** How often the counts are read. */
export const STRAIN_MS = 2000;
/** Strained this many looks in a row before a size goes, so one busy moment changes nothing. */
export const STRAINED_LOOKS = 3;
/** Held back by its connection for this long, more lines show nothing: it starts out so. */
export const SLOW_LOOKS = 6;
/** At ease this many looks in a row before a larger size is tried. */
export const EASY_LOOKS = 2;
/** Making pictures for more than this share of the time leaves a device no room for the rest. */
const BUSY = 0.6;
/** 1080 lines take about twice the time of 720 (measured 2026-12-27): room for that, and to spare. */
const EASY = 0.22;
/**
 * The same two for a video chip, which phones have. It takes in the next picture before the last
 * one is out, and the browser counts each from in to out, waiting and all
 * (frame_encode_metadata_writer.cc in WebRTC), so its share is how many pictures it holds at once
 * and says nothing of how busy the device is. One that can't keep up fills with up to 15
 * (rtc_video_encoder.cc in Chromium). Chrome calls it too much at 2
 * (video_stream_encoder_resource_manager.cc in WebRTC); under 1, each is out before the next.
 */
const CHIP_BUSY = 2;
const CHIP_EASY = 1;

/** One entry of getStats, whose fields a browser may leave out. */
export type SentEntry = { type: string } & Record<string, unknown>;

/** What one look at a sender says. */
export interface SentLook {
	/** Seconds spent making pictures since it began sending; Safari doesn't say. */
	spent?: number;
	/** A video chip makes them; a browser says so only while a camera or microphone is open. */
	chip?: true;
	/** What the browser itself holds the picture back for (Chrome only). */
	heldBack?: 'cpu' | 'bandwidth';
}

export function sentLook(entries: Iterable<SentEntry>): SentLook | undefined {
	for (const entry of entries) {
		if (entry.type !== 'outbound-rtp') continue;
		const [spent, why] = [entry.totalEncodeTime, entry.qualityLimitationReason];
		return {
			...(typeof spent === 'number' && { spent }),
			...(entry.powerEfficientEncoder === true && { chip: true as const }),
			...((why === 'cpu' || why === 'bandwidth') && { heldBack: why })
		};
	}
	return undefined;
}

/** The share of the time between two looks `seconds` apart that went on making pictures. */
export function busyShare(before: SentLook, now: SentLook, seconds: number): number | undefined {
	if (now.spent === undefined || before.spent === undefined || seconds <= 0) return undefined;
	return (now.spent - before.spent) / seconds;
}

/** Whether the device was too busy between two looks `seconds` apart. */
export const isStrained = (before: SentLook, now: SentLook, seconds: number): boolean =>
	now.heldBack === 'cpu' || (busyShare(before, now, seconds) ?? 0) > (now.chip ? CHIP_BUSY : BUSY);

/** Whether a larger size is worth a try; never when the browser doesn't say how busy it was. */
export const isEasy = (before: SentLook, now: SentLook, seconds: number): boolean =>
	!now.heldBack && (busyShare(before, now, seconds) ?? Infinity) < (now.chip ? CHIP_EASY : EASY);

/** The size below `lines`. */
export const smaller = (lines: Lines): Lines => (lines === 1080 ? 720 : 480);
