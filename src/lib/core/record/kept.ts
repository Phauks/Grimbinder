/**
 * The recordings a device can still play back: each one's id and this device's listen key,
 * kept on the device until the recording's keeping time runs out (recording.ts).
 */
import { expired, isRandomId } from '#lib/core/record/recording.ts';

export const KEPT_RECORDINGS_FORMAT = 1;
/** The most recordings one device remembers. */
export const KEPT_RECORDINGS_MAX = 20;

export interface KeptRecording {
	id: string;
	key: string;
	/** When this device first heard of it: the keeping time counts from about here. */
	at: number;
}

interface Stored {
	format: number;
	recordings: KeptRecording[];
}

function isKept(value: unknown): value is KeptRecording {
	const kept = value as KeptRecording | null;
	return (
		typeof kept === 'object' &&
		kept !== null &&
		isRandomId(kept.id) &&
		isRandomId(kept.key) &&
		typeof kept.at === 'number'
	);
}

/** The stored list, newest first, without expired ones; none when stored in another format. */
export function parseKept(raw: unknown, now: number): KeptRecording[] {
	const stored = raw as Stored | null;
	if (stored?.format !== KEPT_RECORDINGS_FORMAT || !Array.isArray(stored.recordings)) return [];
	return stored.recordings.filter(isKept).filter((kept) => !expired(kept.at, now));
}

/** The list with `recording` remembered (once per id, the newest first), ready to store. */
export function keep(
	list: readonly KeptRecording[],
	recording: { id: string; key: string },
	now: number
): Stored {
	const known = list.find((kept) => kept.id === recording.id && kept.key === recording.key);
	const rest = list.filter((kept) => kept.id !== recording.id);
	const recordings = [known ?? { ...recording, at: now }, ...rest].slice(0, KEPT_RECORDINGS_MAX);
	return { format: KEPT_RECORDINGS_FORMAT, recordings };
}
