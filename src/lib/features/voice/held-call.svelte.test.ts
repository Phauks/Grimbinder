import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceListener } from '#lib/features/room/room-socket.svelte.ts';
import { holdCall, letGoOfCall, LINGER_MS } from './held-call.ts';
import type { VoiceCall, VoiceSocket } from './voice-call.svelte.ts';

/** A room's socket, with what the call sent over it, as the room answers it. */
function room() {
	const sent: string[] = [];
	let listener: VoiceListener | undefined;
	const socket = {
		send: (message: { type: string }) => sent.push(message.type),
		listenForVoice: (l: VoiceListener) => {
			listener = l;
			l.receive({ type: 'voice-ice', iceServers: [] } as never);
			return () => (listener = undefined);
		}
	} as unknown as VoiceSocket;
	return { socket, sent, leave: () => listener?.stopping?.() };
}

let mics: MediaStreamTrack[] = [];
const joined = async (call: VoiceCall) => {
	await call.join({ mic: true, camera: false });
	return mics.at(-1)!;
};

beforeEach(() => {
	mics = [];
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(async () => {
		const stream = new AudioContext().createMediaStreamDestination().stream;
		mics.push(...stream.getAudioTracks());
		return stream;
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('a call from one screen to the next', () => {
	it('goes on, and is joined once', async () => {
		const { socket, sent } = room();
		const first = holdCall(socket, 'player', 'ABCD');
		const mic = await joined(first);
		vi.useFakeTimers();
		letGoOfCall(first);
		// Nobody hears this person until a screen shows the call again.
		expect(mic.enabled).toBe(false);
		const second = holdCall(socket, 'player', 'ABCD');
		expect(second).toBe(first);
		expect(mic.enabled).toBe(true);
		vi.advanceTimersByTime(LINGER_MS * 2);
		expect(mic.readyState).toBe('live');
		expect(sent.filter((type) => type === 'voice-join')).toHaveLength(1);
		expect(sent).not.toContain('voice-leave');
		second.stop();
	});

	it('ends when no other screen shows it', async () => {
		const { socket, sent } = room();
		const call = holdCall(socket, 'player', 'ABCD');
		const mic = await joined(call);
		vi.useFakeTimers();
		letGoOfCall(call);
		vi.advanceTimersByTime(LINGER_MS);
		expect(mic.readyState).toBe('ended');
		expect(sent.at(-1)).toBe('voice-leave');
		// Shown again later, it is a new call.
		const next = holdCall(socket, 'player', 'ABCD');
		expect(next).not.toBe(call);
		next.stop();
	});

	it('ends at once when this device leaves the room', async () => {
		const { socket, sent, leave } = room();
		const call = holdCall(socket, 'player', 'ABCD');
		const mic = await joined(call);
		letGoOfCall(call);
		leave();
		expect(mic.readyState).toBe('ended');
		expect(sent.at(-1)).toBe('voice-leave');
	});

	it('keeps a microphone that was off, off', async () => {
		const { socket } = room();
		const call = holdCall(socket, 'player', 'ABCD');
		const mic = await joined(call);
		call.mute('audio', true);
		letGoOfCall(call);
		holdCall(socket, 'player', 'ABCD');
		expect(mic.enabled).toBe(false);
		call.stop();
	});

	it('is another call once someone waiting is let in', async () => {
		const { socket, sent } = room();
		const waiting = holdCall(socket, 'player', 'ABCD', undefined, true);
		const mic = await joined(waiting);
		letGoOfCall(waiting);
		const inside = holdCall(socket, 'player', 'ABCD');
		// Nothing of the waiting room goes with them: not its chat, nor a microphone left on.
		expect(inside).not.toBe(waiting);
		expect(inside.waitingRoom).toBe(false);
		expect(mic.readyState).toBe('ended');
		expect(sent.at(-1)).toBe('voice-leave');
		inside.stop();
	});

	it('is another call as the Storyteller than as a player', () => {
		const { socket } = room();
		const player = holdCall(socket, 'player', 'ABCD');
		const host = holdCall(socket, 'host', 'ABCD');
		expect(host).not.toBe(player);
		host.stop();
	});
});
