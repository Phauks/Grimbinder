import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FULL_OFFER, type VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { ModerationServerMessage } from '#lib/core/sync/room-voice-moderation.ts';
import { cameraSize } from './call-pictures.ts';
import { callSettings } from './call-settings.svelte.ts';
import { KEEP_MS } from './spare-camera.ts';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

/** Every camera and microphone track opened, to see which are still on. */
let cameras: MediaStreamTrack[] = [];
let microphones: MediaStreamTrack[] = [];
let call: VoiceCall;
let sent: { type: string }[] = [];
let connected = true;
let say: (message: VoiceServerMessage | ModerationServerMessage) => void;

beforeEach(() => {
	cameras = [];
	microphones = [];
	sent = [];
	connected = true;
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(async (wanted) => {
		const stream = new MediaStream();
		if (wanted?.audio) {
			const sound = new AudioContext().createMediaStreamDestination().stream;
			microphones.push(sound.getAudioTracks()[0]);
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
		send: (message: { type: string }) => connected && !!sent.push(message),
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
/** A camera turned off runs on for a moment. */
const LET_GO = { timeout: KEEP_MS + 1000 };
/** Microphones held now: while there is one, the device says it is in use. */
const listening = () => microphones.filter((track) => track.readyState === 'live').length;

describe('where calls can’t work', () => {
	it('says so, and asks for neither microphone nor camera', async () => {
		vi.stubGlobal('RTCPeerConnection', undefined);
		await call.join({ mic: true, camera: true });
		vi.unstubAllGlobals();
		expect(call.status).toBe('failed');
		expect(call.problem).toContain('browser');
		expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
		expect(sent).toEqual([]);
	});
});

describe('the camera at the month’s data limit', () => {
	it('is let go, and opens again when cameras are back', async () => {
		await call.join({ mic: true, camera: true });
		expect(live()).toBe(1);

		say({ type: 'voice-cameras-off' });
		await expect.poll(live, LET_GO).toBe(0);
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

describe('the camera while the connection is slow', () => {
	it('stays off when the app turns it off, and on once the person turns it on', async () => {
		await call.join({ mic: true, camera: true });
		const chosen = vi.spyOn(call.watch, 'cameraChosen');
		call.mute('video', true, false);
		await expect.poll(live, LET_GO).toBe(0);
		call.mute('video', false, false);
		await expect.poll(live).toBe(1);
		expect(chosen).not.toHaveBeenCalled();
		call.mute('video', true);
		call.mute('video', false);
		expect(chosen).toHaveBeenCalledOnce();
	});
});

describe('a camera button pressed again and again', () => {
	const press = (times: number) => {
		for (let i = 0; i < times; i++) call.mute('video', !call.muted.video);
	};

	it('never stops the camera, which is the same one once it is left on', async () => {
		await call.join({ mic: true, camera: true });
		const stop = vi.spyOn(cameras[0], 'stop');
		press(6);
		await expect.poll(() => call.local?.getVideoTracks()).toEqual([cameras[0]]);
		expect(stop).not.toHaveBeenCalled();
		expect(cameras).toHaveLength(1);
	});

	it('shows nobody a camera that is off, and lets it go a moment later', async () => {
		await call.join({ mic: true, camera: true });
		press(5);
		await expect.poll(() => call.local?.getVideoTracks()).toEqual([]);
		expect(live()).toBe(1);
		await expect.poll(live, LET_GO).toBe(0);
		expect(cameras).toHaveLength(1);
	});

	it('starts one camera, however slowly it starts', async () => {
		await call.join({ mic: true, camera: false });
		const open = vi.mocked(navigator.mediaDevices.getUserMedia).getMockImplementation()!;
		const started = Promise.withResolvers<void>();
		vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (wanted) => {
			await started.promise;
			return open(wanted);
		});
		press(5);
		started.resolve();
		await expect.poll(() => call.local?.getVideoTracks().length).toBe(1);
		expect(cameras).toHaveLength(1);
		expect(live()).toBe(1);
	});

	it('opens it anew when its picture is to be another', async () => {
		await call.join({ mic: true, camera: true });
		press(1);
		await expect.poll(() => call.local?.getVideoTracks()).toEqual([]);
		vi.spyOn(call.keeper, 'deviceFor').mockReturnValue('another');
		press(1);
		await expect.poll(() => call.local?.getVideoTracks()).toEqual([cameras[1]]);
		expect(live()).toBe(1);
	});

	it('goes at once when this device leaves the call', async () => {
		await call.join({ mic: true, camera: true });
		press(1);
		await expect.poll(() => call.local?.getVideoTracks()).toEqual([]);
		call.leave();
		expect(live()).toBe(0);
	});
});

describe('a camera asked for while the call is still being joined', () => {
	/** Holds the microphone back until let go, as a slow permission prompt does. */
	const slowMic = () => {
		const open = vi.mocked(navigator.mediaDevices.getUserMedia).getMockImplementation()!;
		const held = Promise.withResolvers<void>();
		vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (wanted) => {
			if (wanted?.audio) await held.promise;
			return open(wanted);
		});
		return held.resolve;
	};
	const video = (on: boolean) =>
		say({ type: 'voice-view', on: true, names: {}, ...(!on && { noVideo: true }) } as never);
	const joinDone = async (joining: Promise<void>, letGo: () => void) => {
		letGo();
		await joining;
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
	};

	it('comes on once joined, when the Storyteller turned Video on meanwhile', async () => {
		const letGo = slowMic();
		video(false);
		const joining = call.join({ mic: true, camera: true });
		video(true);
		await joinDone(joining, letGo);
		await expect.poll(live).toBe(1);
		expect(call.muted.video).toBe(false);
		await expect.poll(() => sent.at(-1)).toEqual({ type: 'voice-camera', on: true });
	});

	it('comes on once joined, when its owner turned it on meanwhile', async () => {
		const letGo = slowMic();
		const joining = call.join({ mic: true, camera: false });
		call.mute('video', false);
		await joinDone(joining, letGo);
		await expect.poll(live).toBe(1);
	});

	it('stays off when its owner had it off, or Video went off again', async () => {
		const letGo = slowMic();
		video(false);
		const joining = call.join({ mic: true, camera: true });
		video(true);
		video(false);
		await joinDone(joining, letGo);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(cameras).toHaveLength(0);
		expect(call.muted.video).toBe(true);
	});
});

describe('the microphone while others are muted for a nomination', () => {
	const quiet = (on: boolean, more = {}) =>
		say({ type: 'voice-moderation', view: on ? { heard: [], quiet: true, ...more } : more });

	it('goes off, stays off, and comes back when the nomination is over', async () => {
		await call.join({ mic: true, camera: false });
		quiet(true);
		expect(call.muted.audio).toBe(true);
		expect(call.canTalk).toBe(false);
		call.mute('audio', false);
		expect(call.muted.audio).toBe(true);
		quiet(false);
		expect(call.muted.audio).toBe(false);
	});

	it('stays off for someone who had it off, or whom the Storyteller muted meanwhile', async () => {
		await call.join({ mic: false, camera: false });
		quiet(true);
		quiet(false);
		expect(call.muted.audio).toBe(true);
		call.mute('audio', false);
		quiet(true);
		quiet(false, { muted: true });
		expect(call.muted.audio).toBe(true);
	});

	it('comes on after it for someone who joined during it', async () => {
		quiet(true);
		await call.join({ mic: true, camera: false });
		expect(call.muted.audio).toBe(true);
		quiet(false);
		expect(call.muted.audio).toBe(false);
	});
});

describe('an off microphone', () => {
	afterEach(() => callSettings.update({ talk: 'open' }));

	/** In the call, as the room answers a join. */
	const joined = async (mic = true) => {
		await call.join({ mic, camera: false });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
	};

	it('is let go, and opened again when turned on', async () => {
		await joined();
		expect(listening()).toBe(1);
		call.mute('audio', true);
		await expect.poll(listening).toBe(0);
		call.mute('audio', false);
		await expect.poll(listening).toBe(1);
		await expect.poll(() => call.local?.getAudioTracks()[0]?.enabled).toBe(true);
	});

	it('is let go after joining with it off', async () => {
		await joined(false);
		expect(listening()).toBe(0);
	});

	it('is let go when the Storyteller turns Voice off, and comes back with it', async () => {
		await joined();
		say({ type: 'voice-view', on: true, noVoice: true, names: {} } as never);
		await expect.poll(listening).toBe(0);
		say({ type: 'voice-view', on: true, names: {} } as never);
		await expect.poll(listening).toBe(1);
	});

	it('ends as it was last asked for while the microphone is still opening', async () => {
		await joined(false);
		call.mute('audio', false);
		call.mute('audio', true);
		call.mute('audio', false);
		call.mute('audio', true);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(listening()).toBe(0);
		call.mute('audio', false);
		call.mute('audio', false);
		await expect.poll(listening).toBe(1);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(listening()).toBe(1);
	});

	it('shows as off, and says why, when it can’t be opened again', async () => {
		await joined(false);
		vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(
			new DOMException('busy', 'NotReadableError')
		);
		call.mute('audio', false);
		await expect.poll(() => call.problem).toContain('microphone');
		expect(call.muted.audio).toBe(true);
	});

	it('is held by push to talk, which waits for the next press', async () => {
		callSettings.update({ talk: 'push' });
		await joined();
		call.hush(true);
		expect(listening()).toBe(1);
		say({ type: 'voice-moderation', view: { muted: true } } as never);
		await expect.poll(listening).toBe(0);
	});
});

describe('the voice that is sent', () => {
	it('is the microphone while it is on, and nothing while it is off', async () => {
		await call.join({ mic: true, camera: false });
		const mic = call.local?.getAudioTracks()[0];
		expect(call.voice.stream?.getAudioTracks()).toEqual([mic]);
		call.mute('audio', true);
		await expect.poll(() => call.voice.stream).toBeUndefined();
		await expect.poll(() => mic?.readyState).toBe('ended');
		call.mute('audio', false);
		await expect.poll(() => call.voice.stream?.getAudioTracks()[0]?.readyState).toBe('live');
		expect(call.voice.stream?.getAudioTracks()).toEqual(call.local?.getAudioTracks());
	});

	it('ends as it was last asked for, however fast that changes', async () => {
		await call.join({ mic: true, camera: false });
		for (const off of [true, false, true, false, true]) call.mute('audio', off);
		await expect.poll(() => call.voice.stream).toBeUndefined();
		expect(call.muted.audio).toBe(true);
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

describe('the camera in a game with Pro', () => {
	const view = (more = {}) => say({ type: 'voice-view', on: true, names: {}, ...more });
	const heights = () =>
		vi
			.mocked(navigator.mediaDevices.getUserMedia)
			.mock.calls.map(([wanted]) => (wanted?.video as MediaTrackConstraints | false) || undefined)
			.filter((video) => video !== undefined)
			.map((video) => (video.height as ConstrainULongRange).ideal);

	it('opens large enough for HD, and at its usual size in any other game', async () => {
		view({ pro: true });
		await call.join({ mic: true, camera: true });
		expect(heights()).toEqual([720]);
		call.stop();
	});

	it('grows while open when the game gains Pro', async () => {
		view();
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
		const grow = vi.spyOn(cameras[0], 'applyConstraints');
		const grown = () => grow.mock.calls.map(([to]) => (to?.height as ConstrainULongRange).ideal);
		view({ pro: true });
		await expect.poll(grown).toEqual([720]);
		// Losing Pro leaves the camera as it is: only what it sends goes back.
		view();
		expect(live()).toBe(1);
		expect(heights()).toEqual([480]);
		expect(grown()).toEqual([720]);
	});
});

describe('a camera a phone holds back while another app is in front', () => {
	const told = () =>
		sent.flatMap((message) =>
			message.type === 'voice-camera' ? [(message as unknown as { on: boolean }).on] : []
		);
	const hold = (on: boolean) => {
		const camera = cameras.at(-1)!;
		Object.defineProperty(camera, 'muted', { configurable: true, value: on });
		camera.dispatchEvent(new Event(on ? 'mute' : 'unmute'));
	};

	it('is said to be off until its pictures are back, so nobody sees a frozen one', async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
		expect(told()).toEqual([]);
		hold(true);
		expect(told()).toEqual([false]);
		// Its owner didn't turn it off.
		expect(call.muted.video).toBe(false);
		hold(false);
		expect(told()).toEqual([false, true]);
	});

	it('is said again after joining again meanwhile, and is on once another is opened', async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
		hold(true);
		call.rejoin();
		const joins = () => sent.filter(({ type }) => type === 'voice-join').length;
		await expect.poll(joins, { timeout: 5000 }).toBe(2);
		say({ type: 'voice-joined' });
		await expect.poll(told).toEqual([false, false]);
		await call.keeper.reopen('video');
		await expect.poll(told).toEqual([false, false, true]);
	});
});

describe('a camera the system stops', () => {
	/** The system ends the newest camera, as a failing driver does. */
	const fail = () => {
		const camera = cameras.at(-1);
		camera?.stop();
		camera?.dispatchEvent(new Event('ended'));
	};
	const joined = async () => {
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
	};

	it('opens again', async () => {
		await joined();
		fail();
		await expect.poll(live).toBe(1);
		expect(cameras).toHaveLength(2);
	});

	it('is left alone, and says so, once every one it opens stops at once', async () => {
		await joined();
		for (let opened = 1; opened <= 4; opened++) {
			await expect.poll(() => call.local?.getVideoTracks()[0]).toBe(cameras[opened - 1]);
			// The keeper watches the new camera a moment after the call has it.
			await new Promise((resolve) => setTimeout(resolve, 50));
			fail();
		}
		await expect.poll(() => call.keeper.problem).toContain('The camera keeps stopping');
		expect(cameras).toHaveLength(4);
	});
});

describe('chat on a connection that comes and goes', () => {
	it('keeps a line that came just before the room said where this device is', () => {
		const line = { id: '1', from: 'ben', text: 'Morning', at: 1, scope: 'town' };
		say({ type: 'voice-chat', message: line } as VoiceServerMessage);
		const place = (here: string) =>
			say({
				type: 'voice-view',
				on: true,
				names: {},
				view: { here, rooms: [], communication: {} }
			} as unknown as VoiceServerMessage);
		place('town');
		expect(call.chat.map((l) => l.text)).toEqual(['Morning']);
		// What was said in one place doesn't follow you to the next.
		place('library');
		expect(call.chat).toEqual([]);
	});

	it('says that a message did not go', () => {
		connected = false;
		expect(call.say('Hello')).toBe(false);
		expect(call.chatRefused).toBe(true);
		connected = true;
		expect(call.say('Hello')).toBe(true);
		expect(call.chatRefused).toBe(false);
	});
});

describe('a player who also hosts the room (a party game)', () => {
	it('says their own Record yes as their seat, and turns the call on as the host', () => {
		const hosted: { type: string }[] = [];
		const switches = {
			send: (message: { type: string }) => hosted.push(message),
			listenForVoice: () => () => {}
		} as unknown as VoiceSocket;
		const seat = {
			send: (message: { type: string }) => sent.push(message),
			listenForVoice: () => () => {}
		} as unknown as VoiceSocket;
		const both = new VoiceCall(seat, 'player', undefined, switches);
		sent = [];
		both.chooseRecording(true, false, true);
		both.control({ type: 'voice-record', on: true });
		expect(sent.map((message) => message.type)).toEqual(['voice-record-me']);
		expect(hosted.map((message) => message.type)).toEqual(['voice-record']);
		both.stop();
	});
});

describe('a call on the Storyteller’s own computer', () => {
	const TURN = { urls: ['turn:relay.example:3478'], username: 'a', credential: 'b' };
	const joins = () => sent.filter((message) => message.type === 'voice-join').length;
	const moves = () =>
		say({ type: 'voice-ice', iceServers: [TURN], locked: true, computer: { id: 'theirs' } });

	it('lets go of the call until this person agrees', async () => {
		await call.join({ mic: false, camera: false });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
		const before = joins();
		moves();
		expect(call.route.asks).toBe(true);
		expect(call.status).toBe('ready');
		await call.join({ mic: false, camera: false });
		expect(joins()).toBe(before);

		call.route.agree();
		await call.join({ mic: false, camera: false });
		expect(joins()).toBe(before + 1);

		// Our servers need no yes.
		say({ type: 'voice-ice', iceServers: [TURN] });
		expect(call.route.asks).toBe(false);
	});

	it('grows the camera for HD without closing it, as the call moves', async () => {
		call.route.agree();
		await call.join({ mic: true, camera: true });
		say({ type: 'voice-joined' });
		await expect.poll(() => call.status).toBe('in');
		const grow = vi.spyOn(cameras[0], 'applyConstraints');
		const view = { here: 'town', rooms: [], communication: {} } as never;
		say({ type: 'voice-view', on: true, view, names: {}, pro: true, onHost: true });
		moves();
		await expect.poll(joins).toBe(2);
		await expect.poll(() => grow.mock.calls.length).toBe(1);
		const { width, height } = cameraSize(720);
		expect(grow.mock.calls[0][0]).toMatchObject({
			width: { ideal: width },
			height: { ideal: height }
		});
		// What joined again is the camera from before, never closed.
		expect(cameras).toHaveLength(1);
		expect(cameras[0].readyState).toBe('live');
		expect(call.local?.getVideoTracks()[0]).toBe(cameras[0]);
	});

	it('is not asked about by the person whose computer it is', () => {
		const socket = { send: () => true, listenForVoice: () => () => {} } as unknown as VoiceSocket;
		const theirs = new VoiceCall(socket, 'host', 'ANOTHER');
		const computer = { id: 'own', mine: true as const };
		theirs.route.take({ type: 'voice-ice', iceServers: [], locked: true, computer });
		expect(theirs.route.onHost).toBe(true);
		expect(theirs.route.asks).toBe(false);
	});
});
