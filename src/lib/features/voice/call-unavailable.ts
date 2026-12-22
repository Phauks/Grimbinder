import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';

/** Why voice can't be used, in words. */
export const UNAVAILABLE: Record<
	Extract<VoiceServerMessage, { type: 'voice-unavailable' }>['reason'],
	string
> = {
	'not-set-up': 'Voice is not set up on this server.',
	off: 'The Storyteller has not started voice.',
	full: 'This call has no room for more spectators.',
	budget: 'Voice and video are off for now: this month’s allowance is used up.'
};

/** Why cameras can't be, while voices go on. */
export const CAMERAS_OFF =
	'Cameras are off for now: this month’s video allowance is nearly used up.';

/** Said to a browser that can't use the calls' one video format (core/sync/camera-codec.ts). */
export const NO_CAMERAS =
	'This browser can only use voice in calls. Update it to send and see cameras.';
