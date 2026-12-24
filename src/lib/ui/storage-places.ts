/**
 * The places other accounts on this device have (storage-slot.ts), for what reaches past the
 * page's own: signing out, deleting an account, clearing the device and its notifications. Apart
 * from storage-slot.ts, which every screen loads before it opens.
 */
import { deviceWide, inPlace, place, prefix, readSlots, writeSlots } from './storage-slot.ts';

/** The name in another account's place, whether or not it is in use. */
export function inPlaceOf(userId: string, name: string): string {
	return readSlots().first === userId || deviceWide(name) ? name : prefix(userId) + name;
}

/** The stored names `name` has in every place but this page's. */
export function otherPlacesOf(name: string): string[] {
	const storage = globalThis.localStorage;
	return Array.from({ length: storage?.length ?? 0 }, (_, i) => storage.key(i) ?? '').filter(
		(key) => key !== inPlace(name) && key.replace(/^@[^:]*:/, '') === name
	);
}

/** What is stored under a name that says its place (`inPlaceOf`, `otherPlacesOf`). */
export function readAt(stored: string): unknown {
	try {
		return JSON.parse(globalThis.localStorage.getItem(stored) ?? 'null');
	} catch {
		return undefined;
	}
}

export function writeAt(stored: string, value: unknown): void {
	try {
		globalThis.localStorage.setItem(stored, JSON.stringify(value));
	} catch {
		// Storage blocked: nothing was kept.
	}
}

/** The app's own name for a stored one, or undefined for one in another account's place. */
export function nameHere(stored: string): string | undefined {
	const at = stored.startsWith('@') ? stored.indexOf(':') : -1;
	if (at < 0) return place && !deviceWide(stored) ? undefined : stored;
	return stored.slice(1, at) === place ? stored.slice(at + 1) : undefined;
}

/**
 * The account is deleted: the names of everything in its place start with what this returns. The
 * first account's place stays the device's own, for whoever signs in next.
 */
export function forgetPlaceOf(userId: string): string | undefined {
	const slots = readSlots();
	if (slots.first !== userId) return prefix(userId);
	writeSlots(slots.now && slots.now !== userId ? { now: slots.now } : {});
	return undefined;
}
