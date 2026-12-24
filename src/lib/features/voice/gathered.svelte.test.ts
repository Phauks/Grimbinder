import { expect, it } from 'vitest';
import { gathered } from './call-media.ts';

const HOST = 'a=candidate:1 1 udp 1 192.0.2.1 5000 typ host\r\n';
const OUTSIDE = 'a=candidate:2 1 udp 1 203.0.113.5 5000 typ srflx raddr 0.0.0.0 rport 0\r\n';

/** A connection that finds one address at a time. */
class Finding extends EventTarget {
	iceGatheringState = 'gathering';
	localDescription = { sdp: '' };
	find(line: string): void {
		this.localDescription = { sdp: this.localDescription.sdp + line };
		this.dispatchEvent(new Event('icecandidate'));
	}
}

const settled = async (promise: Promise<void>) =>
	Promise.race([promise.then(() => true), new Promise((r) => setTimeout(() => r(false), 20))]);

it('sends an offer once an address from outside is known, without waiting for the rest', async () => {
	const pc = new Finding();
	const ready = gathered(pc as unknown as RTCPeerConnection);
	pc.find(HOST);
	expect(await settled(ready)).toBe(false);
	pc.find(OUTSIDE);
	expect(await settled(ready)).toBe(true);
});

it('waits for nothing when the address is already known', async () => {
	const pc = new Finding();
	pc.find(OUTSIDE);
	expect(await settled(gathered(pc as unknown as RTCPeerConnection))).toBe(true);
});
