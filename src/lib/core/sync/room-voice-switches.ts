/**
 * Room Settings' switches for the call (CallSwitch), each of which works with the others off:
 * voice, video, chat, screen sharing, quick emoji, and talking outside the app instead.
 */
import { allowReactions } from './room-reactions.ts';
import { allowScreens } from './room-screens.ts';
import type { VoiceClientMessage } from './room-voice-protocol.ts';
import { callInApp, callOutside, switchCall, type VoiceState } from './room-voice.ts';

type SwitchMessage = Extract<
	VoiceClientMessage,
	{ type: 'voice-on' | 'voice-discord' | 'voice-screens' | 'voice-reactions' }
>;

export const isSwitch = (message: VoiceClientMessage): message is SwitchMessage =>
	['voice-on', 'voice-discord', 'voice-screens', 'voice-reactions'].includes(message.type);

/** The call after one of them; `undefined` once nothing is on. */
export function switched(
	voice: VoiceState | undefined,
	message: SwitchMessage
): VoiceState | undefined {
	switch (message.type) {
		case 'voice-on':
			return switchCall(voice, message.on, message.kind);
		case 'voice-discord':
			return message.external ? callOutside(voice, message.link) : callInApp(voice);
		case 'voice-screens':
			return allowScreens(voice, message.on);
		case 'voice-reactions':
			return allowReactions(voice, message.on);
	}
}
