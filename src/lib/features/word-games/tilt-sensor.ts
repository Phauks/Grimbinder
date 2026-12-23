/**
 * The phone's tilt sensor, for a game held on the forehead (Under Your Hat). iPhone and iPad ask the
 * player first, and only from a tap (DeviceOrientationEvent.requestPermission,
 * https://www.w3.org/TR/orientation-event/), so `allowTilt` runs in Start's tap; other browsers
 * have nothing to ask. A device without the sensor, or a no, sends nothing: the game's buttons
 * work the same.
 */
import { attitude, type Attitude } from '#lib/core/word-games/tilt.ts';

type Asks = { requestPermission?: () => Promise<string> };

export async function allowTilt(): Promise<void> {
	if (typeof DeviceOrientationEvent === 'undefined') return;
	try {
		await (DeviceOrientationEvent as unknown as Asks).requestPermission?.();
	} catch {
		// Asked outside a tap (a reload mid-turn): the buttons still work.
	}
}

/** Calls `onturn` as the phone turns; returns the function that stops it. */
export function watchTilt(onturn: (at: Attitude) => void): () => void {
	const listen = (event: DeviceOrientationEvent) => {
		if (event.beta !== null && event.gamma !== null) onturn(attitude(event.beta, event.gamma));
	};
	window.addEventListener('deviceorientation', listen);
	return () => window.removeEventListener('deviceorientation', listen);
}
