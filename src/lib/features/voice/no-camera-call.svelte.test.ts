import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

vi.mock('./call-media.ts', async (original) => ({
	...(await original<typeof import('./call-media.ts')>()),
	// There is no way out of here to look for.
	gathered: () => Promise.resolve()
}));

/** A device in a room, with what it sent and told things as the room would. */
function device() {
	const sent: { type: string; sdp?: string; tracks?: { name: string }[] }[] = [];
	let receive: (message: unknown) => void = () => {};
	const socket = {
		send: (message: { type: string }) => sent.push(message),
		listenForVoice: (listener: { receive: (message: unknown) => void }) => {
			receive = listener.receive;
			return () => {};
		}
	};
	const call = new VoiceCall(socket as unknown as VoiceSocket, 'player');
	const view = (more: object) =>
		receive({ type: 'voice-view', on: true, you: 'ann', names: {}, ...more });
	receive({ type: 'voice-ice', iceServers: [] });
	return { call, sent, view, types: () => sent.map((message) => message.type) };
}

const OFF = { noVoice: true, noVideo: true };
const SCREENS = { screens: true, mayShare: true };
const microphone = () => vi.spyOn(navigator.mediaDevices, 'getUserMedia');

// Trevor, 2027-01-02: "video sharing and reactions should be able to be used without having the
// webcam enabled or on".
describe('a call with voice and video off', () => {
	afterEach(() => vi.restoreAllMocks());

	it('has quick emoji without connecting to anything', () => {
		const { call, view, types } = device();
		view({ ...OFF, react: true });
		expect([call.on, call.linked]).toEqual([false, false]);
		expect([call.reactions.on, call.reactions.allowed, call.reachable]).toEqual([true, true, true]);
		call.reactAloud('👍');
		expect(types()).toEqual(['voice-react']);
		view({ ...OFF, noReactions: true });
		expect(call.reachable).toBe(false);
		call.stop();
	});

	it('is joined for a shared screen, with no microphone or camera asked for', async () => {
		const asked = microphone();
		const { call, sent, view } = device();
		view({ ...OFF, ...SCREENS });
		expect([call.on, call.linked]).toEqual([false, true]);
		await call.join({ mic: true, camera: true });
		expect(asked).not.toHaveBeenCalled();
		const [join] = sent;
		expect(join.type).toBe('voice-join');
		expect(join.sdp).toContain('m=video');
		expect(join.tracks?.map((track) => track.name)).toContain('screen');
		expect(call.screen.sender).toBeDefined();
		expect(call.camera).toBe(true);
		call.stop();
	});

	it('is left and joined again with a microphone once voice comes on', async () => {
		const { call, view, types } = device();
		view({ ...OFF, ...SCREENS });
		await call.join({ mic: true, camera: true });
		view({ noVideo: true, ...SCREENS });
		expect(types()).toEqual(['voice-join', 'voice-leave']);
		expect(call.status).toBe('ready');
		call.stop();
	});

	it('is only watched by a spectator, until they take a seat', async () => {
		const { call, sent, view, types } = device();
		const unseated = { ...OFF, screens: true, cantSend: ['audio', 'video'] };
		view(unseated);
		await call.join({ mic: true, camera: true });
		expect(sent).toEqual([{ type: 'voice-join' }]);
		view(unseated);
		expect(types()).toEqual(['voice-join']);
		view({ ...OFF, ...SCREENS });
		expect(types()).toEqual(['voice-join', 'voice-leave']);
		await call.join({ mic: true, camera: true });
		expect(sent.at(-1)?.sdp).toBeDefined();
		call.stop();
	});

	it('goes on for someone sharing their screen when voice comes on', async () => {
		const { call, view, types } = device();
		view({ ...OFF, ...SCREENS });
		await call.join({ mic: true, camera: true });
		call.screen.own = new MediaStream();
		view({ ...SCREENS, screen: 'ann' });
		expect(types()).toEqual(['voice-join']);
		// Nobody hears or sees them until they turn it on.
		expect(call.muted).toEqual({ audio: true, video: true });
		call.stop();
	});

	it('ends when screen sharing goes off too', async () => {
		const { call, view } = device();
		view({ ...OFF, ...SCREENS });
		await call.join({ mic: true, camera: true });
		view(OFF);
		expect([call.linked, call.status, call.screen.sender]).toEqual([false, 'ready', undefined]);
		call.stop();
	});
});

describe('a device with no microphone', () => {
	afterEach(() => vi.restoreAllMocks());

	it('joins with a place for its screen, and says why it is silent', async () => {
		microphone().mockRejectedValue(new DOMException('', 'NotFoundError'));
		const { call, sent, view } = device();
		view(SCREENS);
		await call.join({ mic: true, camera: true });
		expect(sent[0].tracks?.map((track) => track.name)).toContain('screen');
		expect([call.noMic, call.camera]).toEqual([true, true]);
		expect(call.muted).toEqual({ audio: true, video: true });
		expect(call.problem).toBeTruthy();
		call.stop();
	});
});
