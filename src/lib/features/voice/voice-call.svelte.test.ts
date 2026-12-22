import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FULL_OFFER, type VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

/** Every camera track opened, to see which are still on. */
let cameras: MediaStreamTrack[] = [];
let call: VoiceCall;
let sent: { type: string }[] = [];
let say: (message: VoiceServerMessage) => void;

beforeEach(() => {
	cameras = [];
	sent = [];
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(async (wanted) => {
		const stream = new MediaStream();
		if (wanted?.audio) {
			const sound = new AudioContext().createMediaStreamDestination().stream;
			stream.addTrack(sound.getAudioTracks()[0]);
		}
		if (wanted?.video) {
			const canvas = document.createElement('canvas');
			canvas.width = 480;
			canvas.height = 640;
			canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
			const [track] = canvas.captureStream(5).getVideoTracks();
			cameras.push(track);
			stream.addTrack(track);
		}
		return stream;
	});
	const socket = {
		send: (message: { type: string }) => sent.push(message),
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

const live = () => cameras.filter((track) => track.readyState === 'live').length;

describe('the camera at the month’s data limit', () => {
	it('is let go, and opens again when cameras are back', async () => {
		await call.join({ mic: true, camera: true });
		expect(live()).toBe(1);

		say({ type: 'voice-cameras-off' });
		await expect.poll(live).toBe(0);
		expect(call.muted.video).toBe(true);
		expect(call.canShow).toBe(false);
		// The Storyteller's own switch still says what the Storyteller picked.
		expect(call.videoOn).toBe(true);
		expect(call.problem).toContain('Cameras are off for now');

		say({ type: 'voice-cameras-on' });
		await expect.poll(live).toBe(1);
		expect(call.muted.video).toBe(false);
		expect(call.problem).toBeUndefined();
	});

	it('stays shut for someone who had it off', async () => {
		await call.join({ mic: true, camera: false });
		say({ type: 'voice-cameras-off' });
		say({ type: 'voice-cameras-on' });
		expect(call.muted.video).toBe(true);
		expect(cameras).toHaveLength(0);
	});

	it('is not opened by joining while cameras are off, then comes on with them', async () => {
		say({ type: 'voice-cameras-off' });
		await call.join({ mic: true, camera: true });
		expect(cameras).toHaveLength(0);
		say({ type: 'voice-cameras-on' });
		await expect.poll(live).toBe(1);
	});
});

describe('a connection too many tracks have come and gone on', () => {
	it('is left for a new one, keeping the camera, not answered', async () => {
		await call.join({ mic: true, camera: true });
		const joins = () => sent.filter(({ type }) => type === 'voice-join').length;
		expect(joins()).toBe(1);
		say({ type: 'voice-offer', sdp: 'v'.repeat(FULL_OFFER + 1), tracks: [] });
		await expect.poll(joins, { timeout: 5000 }).toBe(2);
		expect(sent.some(({ type }) => type === 'voice-answer')).toBe(false);
		expect(cameras).toHaveLength(1);
		expect(live()).toBe(1);
	});
});
