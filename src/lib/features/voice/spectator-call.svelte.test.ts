import { expect, it } from 'vitest';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

/** A phone's call, with what it sent the room, told things as the room would. */
function phone() {
	const sent: string[] = [];
	let receive: (message: unknown) => void = () => {};
	const socket = {
		send: (message: { type: string }) => sent.push(message.type),
		listenForVoice: (listener: { receive: (message: unknown) => void }) => {
			receive = listener.receive;
			return () => {};
		}
	};
	const call = new VoiceCall(socket as unknown as VoiceSocket, 'player');
	const view = (cantSend: MediaKind[] = []) =>
		receive({ type: 'voice-view', on: true, you: 'ann', names: {}, cantSend });
	receive({ type: 'voice-ice', iceServers: [] });
	return { call, sent, view };
}

it('a spectator listens without being asked for a microphone, and can send once seated', async () => {
	const { call, sent, view } = phone();
	view(['audio', 'video']);
	expect([call.on, call.voiceOn, call.videoOn]).toEqual([true, false, false]);
	// Room Settings still says what is on for everyone.
	expect(call.room).toEqual({ voice: true, video: true });
	await call.join({ mic: true, camera: true });
	expect(sent).toEqual(['voice-join']);
	expect(call.muted).toEqual({ audio: true, video: true });
	// They take a seat: out, and ready to join again as a player.
	view();
	expect(sent).toEqual(['voice-join', 'voice-leave']);
	expect([call.status, call.voiceOn, call.videoOn]).toEqual(['ready', true, true]);
	call.stop();
});

it('a spectator may send what the game lets spectators send', () => {
	const { call, view } = phone();
	view(['video']);
	expect([call.voiceOn, call.videoOn]).toEqual([true, false]);
	view(['audio']);
	expect([call.voiceOn, call.videoOn]).toEqual([false, true]);
	call.stop();
});
