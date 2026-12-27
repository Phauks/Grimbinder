import { afterEach, beforeEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DeviceKeys } from '#lib/core/sync/call-locks.ts';
import { CallLock } from './call-lock.ts';
import { sendMedia } from './send-media.ts';

const key = (byte: string, id = 0) => ({ id, key: byte.repeat(16) });
const speaking = (voice: string, camera: string, id = 0): DeviceKeys => ({
	own: { audio: key(voice, id), video: key(camera, id), screen: key('ff', id) },
	from: {}
});

// A browser plays no sound, so sends none, before the first press.
beforeEach(() => userEvent.click(document.body));

const ends: (() => void)[] = [];
afterEach(() => ends.splice(0).forEach((end) => end()));

/** A tone and a moving picture, as a microphone and camera would give. */
function media() {
	const sound = new AudioContext();
	const tone = sound.createOscillator();
	const out = sound.createMediaStreamDestination();
	tone.connect(out);
	tone.start();
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [320, 240];
	const pen = canvas.getContext('2d')!;
	const draw = setInterval(() => {
		pen.fillStyle = `hsl(${Date.now() % 360} 80% 50%)`;
		pen.fillRect(0, 0, 320, 240);
	}, 50);
	ends.push(() => (clearInterval(draw), void sound.close()));
	return {
		voice: out.stream.getAudioTracks()[0],
		camera: canvas.captureStream(20).getVideoTracks()[0]
	};
}

/** Two devices, as in a call: `from` sends its voice and camera, locked, and `to` gets them. */
async function call(from: CallLock, to: CallLock | undefined, receives?: RTCConfiguration) {
	const [a, b] = [new RTCPeerConnection(), new RTCPeerConnection(receives)];
	ends.push(() => (a.close(), b.close()));
	a.onicecandidate = ({ candidate }) => void b.addIceCandidate(candidate ?? undefined);
	b.onicecandidate = ({ candidate }) => void a.addIceCandidate(candidate ?? undefined);
	b.ontrack = ({ receiver, track }) => {
		to?.open(receiver, { speaker: 'ann', track: 'any' }, track.kind as 'audio' | 'video');
		// Heard and seen by an element, or the browser may not decode it.
		const element = Object.assign(document.createElement(track.kind as 'audio' | 'video'), {
			srcObject: new MediaStream([track]),
			muted: true
		});
		document.body.append(element);
		void element.play().catch(() => {});
		ends.push(() => element.remove());
	};
	const { voice, camera } = media();
	from.lock(sendMedia(a, voice, camera));
	await a.setLocalDescription();
	await b.setRemoteDescription(a.localDescription!);
	await b.setLocalDescription();
	await a.setRemoteDescription(b.localDescription!);
	/** What arrived at `b`, and what of it could be opened. */
	return async () => {
		const got = { arrived: 0, pictures: 0, sound: 0 };
		for (const stat of (await b.getStats()).values()) {
			if (stat.type !== 'inbound-rtp') continue;
			got.arrived += stat.packetsReceived;
			if (stat.kind === 'video') got.pictures += stat.framesDecoded ?? 0;
			else got.sound += stat.jitterBufferEmittedCount ?? 0;
		}
		return got;
	};
}

const lock = () => {
	const made = new CallLock();
	ends.push(() => made.stop());
	return made;
};

it('carries a voice and a camera to who has their keys', async () => {
	const [from, to] = [lock(), lock()];
	to.keys({ from: { ann: { audio: key('0a'), video: key('0b') } } });
	from.keys(speaking('0a', '0b'));
	const got = await call(from, to);
	await expect.poll(async () => (await got()).pictures, { timeout: 10_000 }).toBeGreaterThan(5);
	await expect.poll(async () => (await got()).sound, { timeout: 10_000 }).toBeGreaterThan(0);

	// Someone else may hear no longer: a new key, and nothing is lost on the way.
	to.keys({ from: { ann: { audio: key('0c', 1), video: key('0d', 1) } } });
	from.keys(speaking('0c', '0d', 1));
	await new Promise((resolve) => setTimeout(resolve, 600));
	const before = await got();
	await expect
		.poll(async () => (await got()).pictures, { timeout: 10_000 })
		.toBeGreaterThan(before.pictures + 5);
});

it('is opened by a browser with only the older way, as OBS had before version 33', async () => {
	const now = globalThis.RTCRtpScriptTransform;
	Reflect.deleteProperty(globalThis, 'RTCRtpScriptTransform');
	// A copy of its own, which looks at the browser as it is now.
	const copy = './call-lock.ts?older';
	const { CallLock: Older } = (await import(
		/* @vite-ignore */ copy
	)) as typeof import('./call-lock.ts');
	globalThis.RTCRtpScriptTransform = now;
	expect([Older.here, Older.opens]).toEqual([false, true]);
	const [from, to] = [lock(), new Older()];
	ends.push(() => to.stop());
	to.keys({ from: { ann: { audio: key('0a'), video: key('0b') } } });
	from.keys(speaking('0a', '0b'));
	const got = await call(from, to, Older.connection);
	await expect.poll(async () => (await got()).pictures, { timeout: 10_000 }).toBeGreaterThan(5);
	await expect.poll(async () => (await got()).sound, { timeout: 10_000 }).toBeGreaterThan(0);

	// Taken back: what still comes can't be opened.
	to.keys({ from: {} });
	from.keys(speaking('0c', '0d', 1));
	await new Promise((resolve) => setTimeout(resolve, 600));
	const { arrived, pictures } = await got();
	await expect.poll(async () => (await got()).arrived).toBeGreaterThan(arrived + 20);
	expect((await got()).pictures).toBe(pictures);
});

it('is noise to who has another key, or none, and to what carries it', async () => {
	for (const to of [lock(), undefined]) {
		to?.keys({ from: { ann: { audio: key('0e'), video: key('0f') } } });
		const from = lock();
		from.keys(speaking('0a', '0b'));
		const got = await call(from, to);
		await expect.poll(async () => (await got()).arrived, { timeout: 10_000 }).toBeGreaterThan(50);
		const { pictures, sound } = await got();
		expect(pictures).toBe(0);
		// Without a lock of its own a device plays what came, which is noise.
		if (to) expect(sound).toBe(0);
	}
});

it('sends nothing before it has a key', async () => {
	const got = await call(lock(), lock());
	await new Promise((resolve) => setTimeout(resolve, 2000));
	expect((await got()).arrived).toBe(0);
});
