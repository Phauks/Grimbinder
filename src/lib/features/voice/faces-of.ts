import type { FacesOf } from './call-faces.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** What of a call its faces come from (call-faces.ts), read where a component shows them. */
export function facesOf(call: VoiceCall): FacesOf {
	return {
		remote: call.remote,
		names: call.names,
		pictures: call.pictures,
		colours: call.colours,
		seats: call.seats,
		mirrored: call.mirrored,
		people: call.people,
		...(call.you ? { you: call.you } : {}),
		...(call.local ? { local: call.local } : {}),
		cameraOff: call.muted.video
	};
}
