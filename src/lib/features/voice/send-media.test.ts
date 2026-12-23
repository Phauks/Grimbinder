import { describe, expect, it } from 'vitest';
import { sendFrom, stopCopies } from './send-media.ts';

/** A camera track that notes its copies and whether it was stopped. */
class FakeTrack {
	stopped = false;
	readonly copies: FakeTrack[] = [];
	clone(): FakeTrack {
		const copy = new FakeTrack();
		this.copies.push(copy);
		return copy;
	}
	stop(): void {
		this.stopped = true;
	}
}

class FakeSender {
	track: FakeTrack | null = null;
	readonly refuses: boolean;
	constructor(refuses = false) {
		this.refuses = refuses;
	}
	replaceTrack(track: FakeTrack | null): Promise<void> {
		if (this.refuses) return Promise.reject(new Error('closed'));
		this.track = track;
		return Promise.resolve();
	}
}

const asSenders = (senders: FakeSender[]) => senders as unknown as RTCRtpSender[];
const asTrack = (track: FakeTrack) => track as unknown as MediaStreamTrack;

describe('sendFrom', () => {
	it('gives each picture after the first a copy of the camera, so none slows another', async () => {
		const [small, large] = [new FakeSender(), new FakeSender()];
		const camera = new FakeTrack();
		await sendFrom(asSenders([small, large]), asTrack(camera), true);
		expect(small.track).toBe(camera);
		expect(large.track).toBe(camera.copies[0]);
		expect(camera.copies).toHaveLength(1);
	});

	it('makes no large picture until it is asked for', async () => {
		const senders = [new FakeSender(), new FakeSender()];
		const camera = new FakeTrack();
		await sendFrom(asSenders(senders), asTrack(camera));
		expect(senders.map((sender) => sender.track)).toEqual([camera, null]);
		expect(camera.copies).toHaveLength(0);
	});

	it('stops the copy when the camera goes off, so its light goes out', async () => {
		const senders = [new FakeSender(), new FakeSender()];
		const camera = new FakeTrack();
		await sendFrom(asSenders(senders), asTrack(camera), true);
		await sendFrom(asSenders(senders), null);
		expect(senders.map((sender) => sender.track)).toEqual([null, null]);
		expect(camera.copies[0].stopped).toBe(true);
		// The camera itself is its caller's to stop.
		expect(camera.stopped).toBe(false);
	});

	it('stops the old copy when another camera takes over', async () => {
		const senders = [new FakeSender(), new FakeSender()];
		const [before, after] = [new FakeTrack(), new FakeTrack()];
		await sendFrom(asSenders(senders), asTrack(before), true);
		await sendFrom(asSenders(senders), asTrack(after), true);
		expect(before.copies[0].stopped).toBe(true);
		expect(after.copies[0].stopped).toBe(false);
	});

	it('stops a copy that could not be sent', async () => {
		const camera = new FakeTrack();
		await expect(
			sendFrom(asSenders([new FakeSender(), new FakeSender(true)]), asTrack(camera), true)
		).rejects.toThrow('closed');
		expect(camera.copies[0].stopped).toBe(true);
	});

	it('never copies a microphone', async () => {
		const microphone = new FakeTrack();
		await sendFrom(asSenders([new FakeSender()]), asTrack(microphone));
		expect(microphone.copies).toHaveLength(0);
	});
});

describe('stopCopies', () => {
	it('stops what a closed connection sent', async () => {
		const senders = [new FakeSender(), new FakeSender()];
		const camera = new FakeTrack();
		await sendFrom(asSenders(senders), asTrack(camera), true);
		stopCopies(asSenders(senders));
		expect(camera.copies[0].stopped).toBe(true);
		expect(camera.stopped).toBe(false);
	});
});
