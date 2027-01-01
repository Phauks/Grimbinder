/** How large this device's picture can be in `call`, where it runs now. */
import { LINES, type Lines } from '#lib/core/sync/call-upload.ts';
import { qualityOf, type DeviceFound, type Quality } from '#lib/core/sync/device-quality.ts';
import { callSettings } from '../call-settings.svelte.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

/** People a need is given for with no call on: a big game with its Storyteller. */
const BIG_GAME = 13;

export function peopleIn(call: VoiceCall | undefined): number {
	const here = Object.keys(call?.names ?? {}).length;
	return here > 1 ? here : BIG_GAME;
}

/** The most lines where the call runs now; none while there is no call. */
function mostIn(call: VoiceCall | undefined): Lines | undefined {
	if (!call?.on) return undefined;
	const { at, computers } = call.servers.now;
	if (at === undefined) return call.servers.paid ? 720 : 480;
	const fits = computers.find(({ id }) => id === at)?.fits;
	// Not tested, or the test failed: the room asks for 720 (largestPicture in room-pro.ts).
	if (!fits?.[480]) return 720;
	return LINES.find((lines) => fits[lines] >= peopleIn(call)) ?? 480;
}

export const qualityIn = (call: VoiceCall | undefined, found: DeviceFound): Quality | undefined =>
	qualityOf(found, {
		people: peopleIn(call),
		call: mostIn(call),
		blur: callSettings.current.blur,
		centre: callSettings.current.centre
	});
