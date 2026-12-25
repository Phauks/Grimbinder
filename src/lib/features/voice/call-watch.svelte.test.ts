import { afterEach, describe, expect, it } from 'vitest';
import { readCounts, sampleOf, type Saving, type StatsEntry } from '#lib/core/sync/call-quality.ts';
import { CallWatch } from './call-watch.svelte.ts';

let watch: CallWatch;

/** A call whose round trip is `rtt`, in ms, with its camera on and others' arriving. */
function watched() {
	const did: string[] = [];
	const on = new Set<Saving>(['camera', 'others']);
	const call = { rtt: 50, connected: true };
	const connection = {
		getStats: async () =>
			new Map<string, StatsEntry>([
				[
					'pair',
					{
						type: 'candidate-pair',
						id: 'pair',
						timestamp: 0,
						nominated: true,
						currentRoundTripTime: call.rtt / 1000
					}
				]
			]) as unknown as RTCStatsReport
	};
	const turn = (one: Saving) => (up: boolean) => {
		if (up) on.add(one);
		else on.delete(one);
		did.push(`${one} ${up ? 'on' : 'off'}`);
	};
	watch = new CallWatch({
		connection: () => (call.connected ? connection : undefined),
		using: () => [...on],
		camera: turn('camera'),
		others: turn('others'),
		tell: (message) => did.push(JSON.stringify(message))
	});
	let now = Date.now();
	/** Looks every 2 s for `seconds`. */
	const during = async (seconds: number, rtt: number) => {
		call.rtt = rtt;
		for (let i = 0; i < seconds; i += 2) await watch.look((now += 2000));
		return did.splice(0);
	};
	watch.joined();
	return { call, on, did, during };
}
afterEach(() => watch.left());

const SLOW = JSON.stringify({ type: 'voice-slow', on: true });
const FINE = JSON.stringify({ type: 'voice-slow', on: false });

describe('a call on a slow connection', () => {
	it('tells the room, turns the camera off, and undoes both when it is fine', async () => {
		const { during } = watched();
		expect(await during(10, 50)).toEqual([]);
		expect(await during(14, 900)).toEqual([SLOW, 'camera off']);
		expect(await during(60, 50)).toEqual(['camera on', FINE]);
	});

	it('leaves on a camera the person turned back on', async () => {
		const { during, on } = watched();
		await during(10, 50);
		await during(14, 900);
		watch.cameraChosen();
		on.add('camera');
		expect(await during(30, 900)).toEqual(['others off']);
	});

	it('tells the room again after joining again, and starts afresh after leaving', async () => {
		const { during, did } = watched();
		await during(10, 50);
		await during(24, 900);
		watch.joined();
		expect(did.splice(0)).toEqual([SLOW]);
		watch.left();
		expect(did.splice(0)).toEqual(['others on']);
		watch.joined();
		expect(did).toEqual([]);
	});

	it('does nothing while the call is joining again', async () => {
		const { during, call } = watched();
		await during(10, 50);
		call.connected = false;
		expect(await during(30, 900)).toEqual([]);
	});
});

it('reads the round trip and what arrives from a real connection', async () => {
	const [here, there] = [new RTCPeerConnection(), new RTCPeerConnection()];
	here.onicecandidate = ({ candidate }) => void there.addIceCandidate(candidate ?? undefined);
	there.onicecandidate = ({ candidate }) => void here.addIceCandidate(candidate ?? undefined);
	const canvas = document.createElement('canvas');
	const pen = canvas.getContext('2d')!;
	const drawing = setInterval(() => {
		pen.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`;
		pen.fillRect(Math.random() * 200, Math.random() * 100, 90, 90);
	}, 40);
	const [camera] = canvas.captureStream(25).getVideoTracks();
	for (const pc of [here, there]) pc.addTrack(camera);
	await here.setLocalDescription();
	await there.setRemoteDescription(here.localDescription!);
	await there.setLocalDescription();
	await here.setRemoteDescription(there.localDescription!);
	const counts = async () =>
		readCounts((await here.getStats()).values() as unknown as Iterable<StatsEntry>);
	const before = await counts();
	await expect
		.poll(async () => sampleOf(await counts(), before), { timeout: 10_000 })
		.toEqual({ rtt: expect.any(Number), lostOut: expect.any(Number), lostIn: 0 });
	clearInterval(drawing);
	for (const pc of [here, there]) pc.close();
});
