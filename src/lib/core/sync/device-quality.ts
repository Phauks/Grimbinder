/**
 * How large a picture this device can send and show in a call, from what it found of itself, and
 * what holds it back (Trevor, 2026-12-27: "add diagnostics and info to players relating to system
 * requirements"). The needs are the call's own figures (call-upload.ts).
 */
import { downloadFor, LINES, OWN_UPLOAD, UPLOAD_SHARE, type Lines } from './call-upload.ts';

/** What was found; a part left out hasn't been tested. */
export interface DeviceFound {
	/** The lines its camera gives; 'none' without one, or when it may not be used. */
	camera?: number | 'none';
	/** The largest picture it makes with time to spare; 'unknown' where the browser doesn't say. */
	processor?: Lines | 'unknown';
	/** Mbps. */
	upload?: number;
	download?: number;
}

export const DEVICE_PARTS = ['camera', 'processor', 'upload', 'download'] as const;
export type DevicePart = (typeof DEVICE_PARTS)[number];

/** Mbps a picture of `lines` needs each way, in a call of `people`, with room to spare. */
export const uploadNeed = (lines: Lines): number => OWN_UPLOAD[lines] / UPLOAD_SHARE;
export const downloadNeed = (lines: Lines, people: number): number =>
	downloadFor(people, lines) / UPLOAD_SHARE;

/** Whether `part` is enough for `lines`; undefined when it wasn't tested, or isn't there. */
export function enough(
	found: DeviceFound,
	part: DevicePart,
	lines: Lines,
	people: number
): boolean | undefined {
	const has = found[part];
	if (has === undefined || has === 'none') return undefined;
	// The call never goes over 720 on a device that can't tell how busy it is (sent-camera.ts).
	if (has === 'unknown') return lines <= 720;
	if (part === 'upload') return has >= uploadNeed(lines);
	if (part === 'download') return has >= downloadNeed(lines, people);
	return has >= lines;
}

/** What keeps a picture from being larger. `call`: where the call runs. */
export type Held = DevicePart | 'browser' | 'blur' | 'centre' | 'call';

export interface Quality {
	lines: Lines;
	/** Nothing at 1080 lines. */
	held?: Held;
}

/** What else holds a picture back: the most lines where the call runs, and what is done to it. */
export interface Around {
	people: number;
	call?: Lines;
	/** The background is blurred. */
	blur?: boolean;
	/** The face is kept in the middle. */
	centre?: boolean;
}

function heldAt(found: DeviceFound, lines: Lines, around: Around): Held | undefined {
	if (around.call !== undefined && around.call < lines) return 'call';
	const part = DEVICE_PARTS.find((one) => enough(found, one, lines, around.people) === false);
	if (part) return part === 'processor' && found.processor === 'unknown' ? 'browser' : part;
	if (lines <= 720) return undefined;
	return around.blur ? 'blur' : around.centre ? 'centre' : undefined;
}

/** The most lines this device's own picture has in a call, once everything was tested. */
export function qualityOf(found: DeviceFound, around: Around): Quality | undefined {
	if (DEVICE_PARTS.some((part) => found[part] === undefined)) return undefined;
	let held: Held | undefined;
	for (const lines of LINES) {
		const now = heldAt(found, lines, around);
		if (!now) return { lines, ...(held && { held }) };
		held = now;
	}
	return { lines: 480, ...(held && { held }) };
}
