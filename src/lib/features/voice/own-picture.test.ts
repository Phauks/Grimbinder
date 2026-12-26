import { describe, expect, it } from 'vitest';
import { QUIET_AFTER_MS } from '#lib/core/sync/quiet-picture.ts';
import { OwnPicture } from './own-picture.ts';

const SMALL = { maxBitrate: 50_000, maxFramerate: 12 };
const VOICE = { carried: true, signing: false, micOn: true, measured: true };

function camera(encodings: RTCRtpEncodingParameters[] = [SMALL]) {
	let now = structuredClone(encodings);
	const sender = {
		sets: 0,
		fail: false,
		getParameters: () => ({ encodings: structuredClone(now) }) as RTCRtpSendParameters,
		async setParameters(parameters: RTCRtpSendParameters) {
			if (sender.fail) throw new Error('InvalidModificationError');
			sender.sets += 1;
			now = parameters.encodings;
		},
		sending: () => now
	};
	return sender;
}

describe('OwnPicture', () => {
	it('slows the small picture while quiet, and brings it back when its owner talks', async () => {
		const picture = new OwnPicture();
		const sender = camera();
		await picture.follow(sender, VOICE, 0);
		expect(sender.sending()).toEqual([{ ...SMALL, maxBitrate: 30_000, maxFramerate: 6 }]);
		picture.talked(100);
		await picture.follow(sender, VOICE, 100);
		expect(sender.sending()).toEqual([{ ...SMALL, maxBitrate: 70_000, maxFramerate: 24 }]);
		await picture.follow(sender, VOICE, 100 + QUIET_AFTER_MS);
		expect(sender.sending()[0].maxBitrate).toBe(30_000);
	});

	it('changes nothing while nothing changed', async () => {
		const picture = new OwnPicture();
		const sender = camera();
		for (const now of [0, 500, 1000]) await picture.follow(sender, VOICE, now);
		expect(sender.sets).toBe(1);
	});

	it('starts again on the new sender a rejoin brings', async () => {
		const picture = new OwnPicture();
		await picture.follow(camera(), VOICE, 0);
		const next = camera();
		await picture.follow(next, VOICE, 500);
		expect(next.sending()[0].maxBitrate).toBe(30_000);
	});

	it('paces from the steady limits on a camera another screen slowed', async () => {
		const sender = camera();
		await new OwnPicture().follow(sender, VOICE, 0);
		const next = new OwnPicture();
		next.talked(500);
		await next.follow(sender, VOICE, 500);
		expect(sender.sending()[0].maxFramerate).toBe(24);
		await next.follow(sender, { ...VOICE, measured: false }, 1000);
		expect(sender.sending()).toEqual([SMALL]);
	});

	it('tries again after the browser refuses a change', async () => {
		const picture = new OwnPicture();
		const sender = camera();
		sender.fail = true;
		await picture.follow(sender, VOICE, 0);
		expect(sender.sending()[0]).toEqual(SMALL);
		sender.fail = false;
		await picture.follow(sender, VOICE, 500);
		expect(sender.sending()[0].maxBitrate).toBe(30_000);
	});

	it('leaves a camera not agreed with the SFU yet alone', async () => {
		const sender = camera([]);
		await new OwnPicture().follow(sender, VOICE, 0);
		expect(sender.sets).toBe(0);
	});
});
