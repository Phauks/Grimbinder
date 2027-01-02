/** What the room has on in its call, as it tells this device (`voice-view`). */
import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';

type Told = Pick<
	Extract<VoiceServerMessage, { type: 'voice-view' }>,
	'on' | 'noVoice' | 'noVideo' | 'screens' | 'cantSend'
>;

export function whatIsOn({ on, noVoice, noVideo, screens, cantSend }: Told) {
	/** The call is voice or video. */
	const media = on && !(noVoice && noVideo);
	return {
		media,
		room: { voice: media && !noVoice, video: media && !noVideo },
		/** Devices connect: for a shared screen alone too, but not for chat or quick emoji. */
		linked: media || (on && screens === true),
		/** The game lets this device send something: not a spectator who only listens. */
		sends: !(cantSend?.includes('audio') && cantSend.includes('video'))
	};
}
