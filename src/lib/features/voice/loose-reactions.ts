/**
 * Whose quick emoji has neither a seat nor a face to show on here: most often the Storyteller's,
 * with voice and video off (Trevor, 2027-01-02: reactions "without having the webcam enabled or
 * on"). LooseReactions shows them with a name instead.
 */
import { callSettings } from './call-settings.svelte.ts';
import { storytellerToPress } from './storyteller-face.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** `covered`: a shared screen is over the board, with only the call's faces under it. */
export function looseReactions(call: VoiceCall, covered: boolean): string[] {
	const arriving = (who: string) =>
		call.on && (who === call.you || call.remote.some((media) => media.speaker === who));
	const shown = (who: string) => {
		if (covered) return arriving(who);
		if (call.seats[who]) return true;
		if (callSettings.current.view !== 'seats') return arriving(who);
		// In the middle of the board (BoardCentreCall).
		return (call.on && who === call.you) || storytellerToPress(call)?.id === who;
	};
	return call.reactions.from.filter((who) => !shown(who));
}
