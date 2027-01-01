import { describe, expect, it } from 'vitest';
import { shownNeed } from './call-upload.ts';
import { downloadNeed, enough, qualityOf, uploadNeed, type DeviceFound } from './device-quality.ts';

const good: DeviceFound = { camera: 1080, processor: 1080, upload: 20, download: 100 };
const around = { people: 13 };

describe('what a device needs for a call', () => {
	it('is a few Mbps each way', () => {
		expect([720, 1080].map((n) => shownNeed(uploadNeed(n as 720)))).toEqual([1, 2]);
		expect([720, 1080].map((n) => shownNeed(downloadNeed(n as 720, 13)))).toEqual([1.5, 2.5]);
	});

	it('is not judged by what was never tested or isn’t there', () => {
		expect(enough({}, 'camera', 720, 13)).toBeUndefined();
		expect(enough({ camera: 'none' }, 'camera', 720, 13)).toBeUndefined();
	});
});

describe('how large its picture can be', () => {
	it('is not said before everything was tested', () => {
		expect(qualityOf({ ...good, upload: undefined }, around)).toBeUndefined();
	});

	it('is 1080 lines when nothing holds it back, also with no camera of its own', () => {
		expect(qualityOf(good, around)).toEqual({ lines: 1080 });
		expect(qualityOf({ ...good, camera: 'none' }, around)).toEqual({ lines: 1080 });
	});

	it('names what holds it back', () => {
		const lines = (more: DeviceFound, extra = {}) =>
			qualityOf({ ...good, ...more }, { ...around, ...extra });
		expect(lines({ camera: 720 })).toEqual({ lines: 720, held: 'camera' });
		expect(lines({ processor: 480 })).toEqual({ lines: 480, held: 'processor' });
		expect(lines({ processor: 'unknown' })).toEqual({ lines: 720, held: 'browser' });
		expect(lines({ upload: 1 })).toEqual({ lines: 720, held: 'upload' });
		expect(lines({ upload: 0.1 })).toEqual({ lines: 480, held: 'upload' });
		expect(lines({}, { blur: true })).toEqual({ lines: 720, held: 'blur' });
		expect(lines({}, { centre: true })).toEqual({ lines: 720, held: 'centre' });
		expect(lines({ camera: 720 }, { call: 480 })).toEqual({ lines: 480, held: 'call' });
	});
});
