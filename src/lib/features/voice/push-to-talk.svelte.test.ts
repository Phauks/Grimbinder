import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { callSettings } from './call-settings.svelte.ts';
import { PushToTalk, talkKeyOf } from './push-to-talk.svelte.ts';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

let call: VoiceCall;
let talk: PushToTalk;
let unlisten: () => void;
let say: (message: unknown) => void;
let sent: string[];

/** This device's microphone is heard: on, sent, and not silent. */
const heard = () => !call.muted.audio && !!call.local?.getAudioTracks()[0]?.enabled;
const key = (type: 'keydown' | 'keyup', init: KeyboardEventInit = {}, on: EventTarget = window) =>
	on.dispatchEvent(new KeyboardEvent(type, { code: 'KeyV', key: 'v', bubbles: true, ...init }));

beforeEach(async () => {
	callSettings.update({ talk: 'open', mic: true, talkKey: { code: 'KeyV', label: 'V' } });
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(async () => {
		return new AudioContext().createMediaStreamDestination().stream;
	});
	sent = [];
	const socket = {
		send: ({ type }: { type: string }) => sent.push(type),
		listenForVoice: (listener: { receive: (message: never) => void }) => {
			say = (message) => listener.receive(message as never);
			return () => {};
		}
	} as unknown as VoiceSocket;
	call = new VoiceCall(socket, 'player');
	talk = new PushToTalk(() => call);
	unlisten = talk.listen();
	say({ type: 'voice-ice', iceServers: [] } satisfies VoiceServerMessage);
	say({ type: 'voice-view', on: true, names: {}, you: 'me' });
});
afterEach(() => {
	unlisten();
	call.stop();
	vi.restoreAllMocks();
	callSettings.update({ talk: 'open', mic: true });
});

/** In the call, as the room answers a join. */
async function join(mic = true): Promise<void> {
	await call.join({ mic, camera: false });
	say({ type: 'voice-joined' });
	await expect.poll(() => call.status).toBe('in');
}

describe('push to talk', () => {
	it('lets nothing through while others are muted for a nomination, and works after it', async () => {
		await join();
		talk.choose('push');
		say({ type: 'voice-moderation', view: { heard: [], quiet: true } });
		expect(talk.ready).toBe(false);
		key('keydown');
		expect(heard()).toBe(false);
		key('keyup');
		say({ type: 'voice-moderation', view: {} });
		expect(heard()).toBe(false);
		key('keydown');
		expect(heard()).toBe(true);
	});

	it('lets the microphone through only while the key is held', async () => {
		await join();
		expect(heard()).toBe(true);
		talk.choose('push');
		expect(heard()).toBe(false);
		key('keydown');
		expect(heard()).toBe(true);
		expect(talk.talking).toBe(true);
		key('keyup');
		expect(heard()).toBe(false);
		// The microphone itself stays in the call, as taking it out and back is slow.
		expect(call.muted.audio).toBe(false);
	});

	it('stays silent through a rejoin and a new microphone', async () => {
		await join();
		talk.choose('push');
		call.rejoin();
		// Up to 1.5 s: it looks for its network addresses first (call-media.ts gathered).
		await expect
			.poll(() => sent.filter((type) => type === 'voice-join').length, { timeout: 4000 })
			.toBe(2);
		expect(heard()).toBe(false);
		const other = new AudioContext().createMediaStreamDestination().stream.getAudioTracks()[0];
		await call.replaceTrack(other);
		expect(other.enabled).toBe(false);
	});

	it('ignores the key in a text field, with Ctrl, and when it is another key', async () => {
		await join();
		talk.choose('push');
		const field = document.body.appendChild(document.createElement('input'));
		key('keydown', {}, field);
		field.remove();
		expect(heard()).toBe(false);
		key('keydown', { ctrlKey: true });
		expect(heard()).toBe(false);
		key('keydown', { code: 'KeyB', key: 'b' });
		expect(heard()).toBe(false);
	});

	it('lets go when the window loses focus, which sends no key up', async () => {
		await join();
		talk.choose('push');
		key('keydown');
		window.dispatchEvent(new Event('blur'));
		expect(heard()).toBe(false);
	});

	it('never lets a muted person through', async () => {
		await join();
		talk.choose('push');
		key('keydown');
		say({ type: 'voice-moderation', view: { muted: true } });
		expect(heard()).toBe(false);
		key('keyup');
		key('keydown');
		expect(heard()).toBe(false);
		expect(talk.ready).toBe(false);
	});

	it('goes back to an open microphone as it was left, on or off', async () => {
		callSettings.update({ mic: false });
		await join(false);
		talk.choose('push');
		expect(heard()).toBe(false);
		talk.hold(true);
		// The off microphone was let go of, so it takes a moment to open.
		await expect.poll(heard).toBe(true);
		talk.hold(false);
		talk.choose('open');
		expect(heard()).toBe(false);
		callSettings.update({ mic: true });
		talk.choose('push');
		talk.choose('open');
		await expect.poll(heard).toBe(true);
	});
});

describe('the key to hold', () => {
	const press = (code: string, k: string, extra = {}) =>
		talkKeyOf({ code, key: k, ctrlKey: false, metaKey: false, altKey: false, ...extra });

	it('is a letter, digit, sign or function key', () => {
		expect(press('KeyB', 'b')).toEqual({ code: 'KeyB', label: 'B' });
		expect(press('Backquote', '`')).toEqual({ code: 'Backquote', label: '`' });
		expect(press('F4', 'F4')).toEqual({ code: 'F4', label: 'F4' });
	});

	it('is never one that moves around the page, presses a button or is part of a shortcut', () => {
		for (const [code, k] of [
			['Space', ' '],
			['Enter', 'Enter'],
			['Tab', 'Tab'],
			['ArrowUp', 'ArrowUp'],
			['ShiftLeft', 'Shift']
		])
			expect(press(code, k)).toBeUndefined();
		expect(press('KeyB', 'b', { ctrlKey: true })).toBeUndefined();
	});
});
