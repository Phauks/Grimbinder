/**
 * Microphones, cameras and what went wrong opening them, for the room's voice and video call
 * (online play). Pure: features/voice/call-media.ts asks the browser and words the problems.
 */
import { isIos, type BrowserInfo } from '../install/install-route.ts';

/**
 * Why the microphone or camera couldn't be opened, from the error `getUserMedia` threw
 * (w3.org/TR/mediacapture-streams, "getUserMedia" errors; MDN MediaDevices.getUserMedia):
 * - `denied`: the person, or the browser's setting for this site, said no (NotAllowedError).
 * - `system-denied`: the phone or computer itself blocks the browser (Chrome's "Permission
 *   denied by system").
 * - `no-device`: there is no microphone or camera (NotFoundError).
 * - `in-use`: another app holds it, such as a phone call (NotReadableError, Firefox's
 *   AbortError, old Chrome's TrackStartError).
 * - `gone`: the chosen one is no longer there (OverconstrainedError on its deviceId).
 * - `insecure`: the page isn't on https, or the browser has no getUserMedia at all, as in some
 *   apps' own web views (SecurityError, NotSupportedError, or no `navigator.mediaDevices`).
 * - `failed`: anything else.
 */
export type MediaProblem =
	'denied' | 'system-denied' | 'no-device' | 'in-use' | 'gone' | 'insecure' | 'failed';

/** The problem behind a getUserMedia error's `name` and `message`. */
export function mediaProblem(name: string | undefined, message = ''): MediaProblem {
	switch (name) {
		case 'NotAllowedError':
		case 'PermissionDeniedError':
			return /by system/i.test(message) ? 'system-denied' : 'denied';
		case 'NotFoundError':
		case 'DevicesNotFoundError':
			return 'no-device';
		case 'NotReadableError':
		case 'TrackStartError':
		case 'AbortError':
			return 'in-use';
		case 'OverconstrainedError':
		case 'ConstraintNotSatisfiedError':
			return 'gone';
		case 'SecurityError':
		case 'NotSupportedError':
		case 'NoMediaDevices':
			return 'insecure';
		default:
			return 'failed';
	}
}

/** A microphone or camera as `enumerateDevices` lists it. */
export interface MediaInput {
	deviceId: string;
	label: string;
}

/**
 * Chrome lists the system's default device twice: as itself and as `default` ("Default -
 * Headset"), and the same for `communications` on Windows. Those copies go, so each device is
 * listed once; picking none follows the system's default, which is what a new Bluetooth
 * headset becomes.
 */
export function listedInputs(inputs: MediaInput[]): MediaInput[] {
	const seen = new Set<string>();
	const listed: MediaInput[] = [];
	for (const input of inputs) {
		if (!input.deviceId || input.deviceId === 'default' || input.deviceId === 'communications')
			continue;
		if (seen.has(input.deviceId)) continue;
		seen.add(input.deviceId);
		listed.push(input);
	}
	return listed;
}

/**
 * The device to open: the one the person picked while it is still there, otherwise none (the
 * system's default). A Bluetooth headset that was switched off falls back this way.
 */
export function inputToOpen(inputs: MediaInput[], picked: string | undefined): string | undefined {
	if (!picked) return undefined;
	return inputs.some((input) => input.deviceId === picked) ? picked : undefined;
}

/**
 * Whether the microphone or camera in use has to be opened again after the device list changed:
 * the one it came from is gone (unplugged, switched off), or the person follows the system's
 * default and that changed (a headset was connected).
 */
export function inputMoved(
	before: MediaInput[],
	after: MediaInput[],
	using: string | undefined,
	picked: string | undefined
): boolean {
	if (using && !after.some((input) => input.deviceId === using)) return true;
	if (picked) return false;
	const defaultOf = (list: MediaInput[]) =>
		list.find((input) => input.deviceId === 'default')?.label ?? list[0]?.deviceId;
	return defaultOf(before) !== defaultOf(after);
}

/** Which way a camera faces: toward the person (front) or away (back), as MediaTrackSettings says. */
export type CameraFacing = 'user' | 'environment';

/** What Flip camera opens next: the other side of a phone, or another camera by its id. */
export type FlipTo = { facing: CameraFacing } | { deviceId: string };

/**
 * Where Flip camera goes from the camera in use. A camera that says which way it faces (phones
 * and tablets) turns to the other side by facing, not by device: a phone's back may list several
 * cameras (wide, ultra-wide, zoom) and asking for the side gets its main one (w3.org/TR/
 * mediacapture-streams, facingMode). A camera that faces no reported way (a computer's) goes to
 * the next one in the list, round to the first. None with fewer than two cameras.
 */
export function flipTarget(
	cameras: MediaInput[],
	using: { deviceId?: string; facing?: string }
): FlipTo | undefined {
	if (using.facing === 'user') return { facing: 'environment' };
	if (using.facing === 'environment') return { facing: 'user' };
	if (cameras.length < 2) return undefined;
	const at = cameras.findIndex((camera) => camera.deviceId === using.deviceId);
	return { deviceId: cameras[(at + 1) % cameras.length].deviceId };
}

/** Where the phone is, for how to allow the microphone again: each says it differently. */
export type CallPlatform = 'ios-safari' | 'ios-app' | 'android' | 'desktop';

/** The platform from the browser's own description. */
export function callPlatform(browser: BrowserInfo): CallPlatform {
	if (isIos(browser)) return browser.standalone ? 'ios-app' : 'ios-safari';
	return /Android/.test(browser.userAgent) ? 'android' : 'desktop';
}
