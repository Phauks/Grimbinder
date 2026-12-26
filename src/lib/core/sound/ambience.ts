/**
 * Day and night sound (plan U3, Trevor 2026-10-26): one field recording plays under the night
 * and one under the day, each looped without a seam. Trevor heard layered parts first and
 * found they "sound bad overlapping", so it is one recording at a time. The app has one of its
 * own for each; every other one is a sound pack's music, from the Workshop or the person's own
 * (Trevor, 2026-12-26: "Move all"). Both are public domain (the repository is public, so
 * nothing with a licence that bars sharing the raw files) and credited in About. The files
 * live in `static/sounds/ambience/` and are stored on a device only once they play.
 */

import { isPackSoundId } from './soundboard.ts';

/** The night or the day, each with its own recording. */
export type AmbienceScene = 'night' | 'day';

export interface AmbienceMix {
	/** Also its file name in `AMBIENCE_PATH`, with `.mp3`. */
	id: string;
	kind: AmbienceScene;
	/** What it is, as the drop-downs list it. */
	name: string;
	/** Where it was recorded. */
	place: string;
	/** Who recorded it, when the source names them; the Park Service names no one. */
	recordist?: string;
	source: 'National Park Service';
	page: string;
}

const AMBIENCE_PATH = '/sounds/ambience';

const ROMO = 'https://www.nps.gov/romo/learn/photosmultimedia/sounds-ambient-soundscapes.htm';

function nps(id: string, kind: AmbienceScene, name: string, place: string): AmbienceMix {
	return { id, kind, name, place, source: 'National Park Service', page: ROMO };
}

export const AMBIENCE_MIXES: readonly AmbienceMix[] = [
	nps('night-meadow', 'night', 'Evening meadow', 'Moraine Park, Rocky Mountain'),
	nps('day-forest', 'day', 'Forest', 'Lawn Lake, Rocky Mountain')
];

/** What a new device plays: the National Park Service's quietest night and day. */
export const DEFAULT_AMBIENCE: Readonly<Record<AmbienceScene, string>> = {
	night: 'night-meadow',
	day: 'day-forest'
};

/** A recording's URL. */
export function ambienceUrl(mix: AmbienceMix): string {
	return `${AMBIENCE_PATH}/${mix.id}.mp3`;
}

export function ambienceMix(id: string): AmbienceMix | undefined {
	return AMBIENCE_MIXES.find((mix) => mix.id === id);
}

/** The app's own recordings a scene can play, in the drop-down before any pack's music. */
export function ambienceOptions(scene: AmbienceScene): AmbienceMix[] {
	return AMBIENCE_MIXES.filter((mix) => mix.kind === scene);
}

/** Whether an id may be a scene's sound: one of the recordings, or a sound pack's music. */
export function isAmbienceId(id: unknown): id is string {
	return typeof id === 'string' && (ambienceMix(id) !== undefined || isPackSoundId(id));
}

/**
 * A scene's stored recording, as any build saved it; an unknown one becomes the default. A
 * pack's music is kept even while its pack isn't on this device.
 */
export function parseAmbience(scene: AmbienceScene, raw: unknown): string {
	return isPackSoundId(raw) || ambienceOptions(scene).some((mix) => mix.id === raw)
		? (raw as string)
		: DEFAULT_AMBIENCE[scene];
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
