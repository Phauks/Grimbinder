import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SpeakingMeter } from './speaking.ts';

const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).forEach((one) => one()));

/** A voice heard over a real connection, played here as CallAudio plays it, as loud as `say` sets. */
async function voiceOverCall() {
	const [here, there] = [new RTCPeerConnection(), new RTCPeerConnection()];
	here.onicecandidate = ({ candidate }) => void there.addIceCandidate(candidate ?? undefined);
	there.onicecandidate = ({ candidate }) => void here.addIceCandidate(candidate ?? undefined);
	const context = new AudioContext();
	const [tone, volume] = [context.createOscillator(), context.createGain()];
	const sent = context.createMediaStreamDestination();
	volume.gain.value = 0;
	tone.connect(volume).connect(sent);
	tone.start();
	there.addTrack(sent.stream.getAudioTracks()[0]);
	const arrived = new Promise<MediaStream>((resolve) => {
		here.ontrack = ({ track }) => resolve(new MediaStream([track]));
	});
	await there.setLocalDescription();
	await here.setRemoteDescription(there.localDescription!);
	await here.setLocalDescription();
	await there.setRemoteDescription(here.localDescription!);
	const stream = await arrived;
	const audio = Object.assign(new Audio(), { srcObject: stream });
	await audio.play();
	undo.push(() => {
		for (const pc of [here, there]) pc.close();
		audio.srcObject = null;
		void context.close();
	});
	return { here, stream, say: (loud: number) => (volume.gain.value = loud) };
}

it('lights someone up while their voice is heard, and nobody once they stop or go', async () => {
	// Browsers hold sound back until the page is pressed.
	await userEvent.click(document.body);
	const { here, stream, say } = await voiceOverCall();
	let talking: readonly string[] = [];
	const meter = new SpeakingMeter(
		(ids) => (talking = ids),
		() => here.getStats()
	);
	undo.push(() => meter.stop());
	const ann = { id: 'ann', stream };
	meter.watch([ann]);
	await new Promise((resolve) => setTimeout(resolve, 600));
	expect(talking).toEqual([]);
	say(0.3);
	await expect.poll(() => talking, { timeout: 5000 }).toEqual(['ann']);
	say(0);
	await expect.poll(() => talking, { timeout: 5000 }).toEqual([]);
	say(0.3);
	await expect.poll(() => talking, { timeout: 5000 }).toEqual(['ann']);
	meter.watch([]);
	expect(talking).toEqual([]);
});
