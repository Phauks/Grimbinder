/**
 * The recordings a device can still play back: each one's id and this device's listen key,
 * kept on the device until the recording's keeping time runs out (recording.ts).
 */
import { expired, isRandomId } from '#lib/core/record/recording.ts';

export const KEPT_RECORDINGS_FORMAT = 1;
/**
 * The most keys one device remembers. Each expires by itself after the keeping time, so this
 * only stops a runaway list; a key dropped early would take away someone's way to delete.
 */
export const KEPT_RECORDINGS_MAX = 200;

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

/**
 * The list with `recording` remembered, the newest first, ready to store. A recording can have
 * more than one key here: a Storyteller who hands over and plays on gets a second one, and
 * needs both to hear and delete every part of them.
 */
export function keep(
	list: readonly KeptRecording[],
	recording: { id: string; key: string },
	now: number
): Stored {
	const known = list.find((kept) => kept.id === recording.id && kept.key === recording.key);
	const rest = list.filter((kept) => kept !== known);
	const recordings = [known ?? { ...recording, at: now }, ...rest].slice(0, KEPT_RECORDINGS_MAX);
	return { format: KEPT_RECORDINGS_FORMAT, recordings };
}

/** One recording and every key this device holds for it, newest first by when it was first heard of. */
export interface KeptKeys {
	id: string;
	keys: string[];
	/** When this device first heard of it. */
	at: number;
}

/** The kept list as one entry for each recording. */
export function byRecording(list: readonly KeptRecording[]): KeptKeys[] {
	const recordings = new Map<string, KeptKeys>();
	for (const kept of list) {
		const known = recordings.get(kept.id);
		if (known) {
			known.keys.push(kept.key);
			known.at = Math.min(known.at, kept.at);
		} else recordings.set(kept.id, { id: kept.id, keys: [kept.key], at: kept.at });
	}
	return [...recordings.values()];
}
