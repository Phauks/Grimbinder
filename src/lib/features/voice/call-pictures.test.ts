import { describe, expect, it, vi } from 'vitest';
import { fitPictures, PICTURES, scaleTo } from './call-pictures.ts';

const [small, large] = PICTURES;

describe('how much a camera picture is shrunk', () => {
	it('sends an upright phone the same number of pixels as one lying down', () => {
		expect(scaleTo({ width: 640, height: 480 }, small)).toBeCloseTo(640 / 240);
		expect(scaleTo({ width: 480, height: 640 }, small)).toBeCloseTo(640 / 240);
	});

	it('fits both sides, whichever is the tighter', () => {
		expect(scaleTo({ width: 1280, height: 720 }, large)).toBe(2);
		expect(scaleTo({ width: 960, height: 960 }, large)).toBe(2);
	});

	it('never makes a picture bigger', () => {
		expect(scaleTo({ width: 160, height: 120 }, small)).toBe(1);
	});

	it('takes a camera that does not say its size to be the size asked for', () => {
		expect(scaleTo(undefined, small)).toBeCloseTo(640 / 240);
		expect(scaleTo({}, large)).toBe(1);
	});
});

describe('a camera turned on or switched mid-call', () => {
	const track = {
		getSettings: () => ({ width: 1280, height: 960 })
	} as unknown as MediaStreamTrack;

	it('has both pictures sized to it', async () => {
		const senders = PICTURES.map(() => {
			const encodings = [{ scaleResolutionDownBy: 1 }];
			const getParameters = () => ({ encodings }) as unknown as RTCRtpSendParameters;
			return { encodings, getParameters, setParameters: vi.fn(async () => {}) };
		});
		await fitPictures(senders, track);
		expect(senders.map((s) => s.encodings[0].scaleResolutionDownBy)).toEqual([1280 / 240, 2]);
		for (const { setParameters } of senders) expect(setParameters).toHaveBeenCalledOnce();
	});

	it('is still sent when the browser refuses the new sizes', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const refuses = {
			getParameters: () => ({ encodings: [] }) as unknown as RTCRtpSendParameters,
			setParameters: () => Promise.reject(new Error('no'))
		};
		await expect(fitPictures([refuses], track)).resolves.toBeUndefined();
		warn.mockRestore();
	});
});
