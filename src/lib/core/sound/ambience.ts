/**
 * Day and night sound (plan U3, Trevor 2026-10-26): one recording plays under the night and one
 * under the day, each looped without a seam. Trevor heard layered parts first and found they
 * "sound bad overlapping", so it is one recording at a time. Each is a sound pack's music, from
 * the Workshop or the person's own: the app has none of its own (Trevor, 2026-12-28: "Move them
 * to the Workshop"), so a scene is silent until one is chosen.
 */

import { isPackSoundId } from './soundboard.ts';

/** The night or the day, each with its own recording. */
export type AmbienceScene = 'night' | 'day';

/** A scene with no sound, as a new device's are. */
export const NO_AMBIENCE = 'none';

/**
 * A scene's stored sound, as any build saved it; an unknown one is none. A pack's music is kept
 * even while its pack isn't on this device.
 */
export function parseAmbience(raw: unknown): string {
	return isPackSoundId(raw) ? raw : NO_AMBIENCE;
}

/**
 * Where a looped recording of `duration` seconds is at `nowMs` on the wall clock, so devices
 * that start it at different moments still play the same point together, as near as their
 * clocks agree.
 */
export function loopOffset(nowMs: number, duration: number): number {
	if (!(duration > 0) || !Number.isFinite(nowMs)) return 0;
	return (nowMs / 1000) % duration;
}
