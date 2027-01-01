/** What a voice message changes in a room's call: its rooms, phase and rules (room-voice.ts). */
import { allowReactions } from './room-reactions.ts';
import { type VoiceClientMessage } from './room-voice-protocol.ts';
import {
	allToTown,
	closeRoom,
	lockRoom,
	moveTo,
	openRoom,
	renameRoom,
	setCall,
	setMovementLocked,
	setPhase,
	setRoomCap,
	setRoomCount,
	isStoryteller,
	setRoomLook,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

/** Changes the voice room (the Storyteller's controls and moves); `undefined` when not allowed. */
export function changed(
	voice: VoiceState,
	roster: VoiceMember[],
	speaker: string,
	message: VoiceClientMessage
): VoiceState | undefined {
	switch (message.type) {
		case 'voice-move': {
			const st = isStoryteller(speaker);
			const who = st && message.member ? message.member : speaker;
			return moveTo(voice, roster, who, message.room, st);
		}
		case 'voice-phase':
			return setPhase(voice, message.phase);
		case 'voice-open-room':
			return openRoom(
				voice,
				crypto.randomUUID().slice(0, 8),
				message.name,
				message.cap,
				message.look
			);
		case 'voice-close-room':
			return closeRoom(voice, message.room);
		case 'voice-room-name':
			return renameRoom(voice, message.room, message.name);
		case 'voice-room-look':
			return setRoomLook(voice, message.room, message.look);
		case 'voice-rooms':
			return setRoomCount(
				voice,
				message.count,
				() => crypto.randomUUID().slice(0, 8),
				(n) => `Room ${n}`
			);
		case 'voice-room-cap':
			return setRoomCap(voice, message.room, message.cap);
		case 'voice-lock-room':
			return lockRoom(voice, message.room, message.locked);
		case 'voice-all-to-town':
			return allToTown(voice);
		case 'voice-movement':
			return setMovementLocked(voice, !message.free);
		case 'voice-call':
			return setCall(voice, roster, message.members);
		case 'voice-reactions':
			return allowReactions(voice, message.on);
		case 'voice-listen':
			return { ...voice, storytellerListens: message.on ? true : undefined };
		case 'voice-communication': {
			const { rules: communication, deadSpeak, silentSeats } = message;
			return { ...voice, communication, deadSilent: deadSpeak === false || undefined, silentSeats };
		}
		default:
			return undefined;
	}
}
