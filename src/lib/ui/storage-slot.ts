/**
 * Each account signed in on this device keeps its things in a place of its own (Trevor,
 * 2026-12-23: "Can we allow for multiple accounts to be added at the same time, so users can swap
 * between them?"), so one account's scripts, games and settings are never shown to another or
 * saved to it.
 *
 * The device's own place holds what was stored before anyone signed in, and is the first
 * account's: it keeps what it had. Every other account's keys and databases have its ID in front
 * of their names. Signing out goes back to the device's own place, and signing in again finds
 * what was left.
 *
 * A page reads its place once, as it loads, so a store never sees it change: moving to another
 * account's place is a reload (`moveTo`, from the root layout).
 */
import { PHONE_FRAME_PREFIX } from './phone-frame.ts';

export const SLOTS_KEY = 'grim-games:slots:v1';

interface Slots {
	/** The account whose place is the device's own. */
	first?: string;
	/** The account in use, whose place pages load with. */
	now?: string;
}

/**
 * What stays the device's whichever account is in use: its microphone and camera, how its screen
 * is laid out, and the app's own bookkeeping. Names ending in `:` are all that start so. Anything
 * not here belongs to the account.
 */
export const DEVICE_WIDE: readonly string[] = [
	SLOTS_KEY,
	'grim-games:age-said:v1',
	'grim-games:call-devices:v1',
	'grim-games:call-settings:v1',
	'grim-games:collapsed:',
	'grim-games:collapsed-group:',
	'grim-games:counts-off:v1',
	'grim-games:error-log:v1',
	'grim-games:nav-collapsed',
	'grim-games:table-hidden:',
	'grim-games:table-widths:',
	'grim-games:update-checked'
];

export function readSlots(): Slots {
	try {
		const raw = JSON.parse(globalThis.localStorage?.getItem(SLOTS_KEY) ?? '{}') as unknown;
		if (typeof raw !== 'object' || raw === null) return {};
		const { first, now } = raw as Record<string, unknown>;
		return {
			...(typeof first === 'string' ? { first } : {}),
			...(typeof now === 'string' ? { now } : {})
		};
	} catch {
		return {};
	}
}

/** Whether it was stored: a browser that keeps nothing has nothing to keep apart. */
export function writeSlots(slots: Slots): boolean {
	try {
		if (!globalThis.localStorage) return false;
		globalThis.localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
		return true;
	} catch {
		return false;
	}
}

/** A phone frame on the Test room page is a device of its own already (stored.ts). */
function inPhoneFrame(): boolean {
	const { name } = globalThis as { name?: unknown };
	return typeof name === 'string' && name.startsWith(PHONE_FRAME_PREFIX);
}

/** The account whose place these slots say; empty for the device's own. */
const placeOf = ({ first, now }: Slots): string => (now && now !== first ? now : '');

/** This page's place, for as long as it is open. */
export const place = inPhoneFrame() ? '' : placeOf(readSlots());

/** What the names of an account's keys and databases start with. */
export const prefix = (userId: string) => `@${userId}:`;

export const deviceWide = (name: string) =>
	DEVICE_WIDE.some((own) => (own.endsWith(':') ? name.startsWith(own) : name === own));

/** The name a key or database goes by in this page's place. */
export function inPlace(name: string): string {
	return place && !deviceWide(name) ? prefix(place) + name : name;
}

/**
 * Whether this page's place is the account's (or, with nobody signed in, the device's own). The
 * first account ever signed in here takes the device's own place.
 */
export function isPlaceOf(userId: string | undefined): boolean {
	if (inPhoneFrame()) return true;
	const slots = readSlots();
	// Only from the device's own place, so no account's things are left behind in another.
	if (userId && !slots.first && !place) {
		if (!writeSlots({ ...slots, first: userId })) return true;
		slots.first = userId;
	}
	return placeOf({ first: slots.first, now: userId }) === place;
}

/** Pages load with the account's place from now on; false when that couldn't be stored. */
export function moveTo(userId: string | undefined): boolean {
	return writeSlots({ first: readSlots().first, ...(userId ? { now: userId } : {}) });
}
