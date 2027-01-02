import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { KEEP_MS } from './spare-camera.ts';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

type Sent = { type: string; tracks?: { name: string; idle?: true }[]; on?: boolean };

let call: VoiceCall;
let sent: Sent[] = [];
let say: (message: VoiceServerMessage) => void;
/** Every camera track there is, copies too: any still live keeps the camera's light on. */
let cameras: MediaStreamTrack[] = [];

const watched = (track: MediaStreamTrack): MediaStreamTrack => {
	cameras.push(track);
	const clone = track.clone.bind(track);
	track.clone = () => watched(clone());
	return track;
};
/** A camera turned off runs on for a moment. */
const LET_GO = { timeout: KEEP_MS + 1000 };
const live = () => cameras.filter((track) => track.readyState === 'live').length;
const types = () => sent.map(({ type }) => type);
const idle = () =>
	sent
		.findLast(({ type }) => type === 'voice-join')
		?.tracks?.filter((track) => track.idle)
		.map((track) => track.name);

beforeEach(() => {
	[sent, cameras] = [[], []];
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(async (wanted) => {
		const stream = new MediaStream();
		if (wanted?.audio)
			stream.addTrack(new AudioContext().createMediaStreamDestination().stream.getAudioTracks()[0]);
		if (wanted?.video) {
			const canvas = document.createElement('canvas');
			canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
			stream.addTrack(watched(canvas.captureStream(5).getVideoTracks()[0]));
		}
		return stream;
	});
	const socket = {
		send: (message: Sent) => sent.push(message),
		listenForVoice: (listener: { receive: (message: never) => void }) => {
			say = (message) => listener.receive(message as never);
			return () => {};
		}
	} as unknown as VoiceSocket;
	call = new VoiceCall(socket, 'player');
	say({ type: 'voice-ice', iceServers: [] });
});
afterEach(() => {
	call.stop();
	vi.restoreAllMocks();
});

describe('what the room is told on joining', () => {
	it('is which streams send nothing yet', async () => {
		await call.join({ mic: false, camera: false });
		expect(idle()).toEqual(['mic', 'cam', 'cam-large', 'screen', 'spare']);
	});

	it('has the large picture idle even with the camera on', async () => {
		await call.join({ mic: true, camera: true });
		expect(idle()).toEqual(['cam-large', 'screen', 'spare']);
		expect(live()).toBe(1);
	});
});

describe('the large picture', () => {
	it('is sent only while the room asks for it, which is told once it is', async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-large', on: true });
		await expect.poll(types).toContain('voice-large');
		expect(live()).toBe(2);
		say({ type: 'voice-large', on: false });
		await expect.poll(live).toBe(1);
		expect(types().filter((type) => type === 'voice-large')).toHaveLength(1);
	});

	it('lets go of the camera with the small one, asked for at the same moment or not', async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-large', on: true });
		call.mute('video', true);
		await expect.poll(live, LET_GO).toBe(0);
		await expect.poll(types).toContain('voice-camera');
		expect(types()).not.toContain('voice-large');
	});

	it('is let go when the call is left while it starts', async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-large', on: true });
		await Promise.resolve();
		call.leave();
		await expect.poll(live).toBe(0);
	});
});

it('a camera turned off and straight on again stays on', async () => {
	await call.join({ mic: true, camera: true });
	call.mute('video', true);
	call.mute('video', false);
	await expect.poll(types).toContain('voice-camera');
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(live()).toBe(1);
	expect(sent.filter(({ type }) => type === 'voice-camera').at(-1)?.on).toBe(true);
});
