import { describe, expect, it } from 'vitest';
import {
	callPlatform,
	flipTarget,
	inputMoved,
	inputToOpen,
	listedInputs,
	mediaProblem
} from './call-devices.ts';

describe('mediaProblem', () => {
	it('tells a refusal by the person from one by the system', () => {
		expect(mediaProblem('NotAllowedError', 'Permission denied')).toBe('denied');
		expect(mediaProblem('NotAllowedError', 'Permission denied by system')).toBe('system-denied');
		// Safari's wording.
		expect(
			mediaProblem(
				'NotAllowedError',
				'The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.'
			)
		).toBe('denied');
	});

	it('names missing, busy, gone and insecure devices', () => {
		expect(mediaProblem('NotFoundError')).toBe('no-device');
		expect(mediaProblem('NotReadableError')).toBe('in-use');
		expect(mediaProblem('AbortError')).toBe('in-use');
		expect(mediaProblem('OverconstrainedError')).toBe('gone');
		expect(mediaProblem('SecurityError')).toBe('insecure');
		expect(mediaProblem('NotSupportedError')).toBe('insecure');
		expect(mediaProblem('NoMediaDevices')).toBe('insecure');
		expect(mediaProblem('TypeError')).toBe('failed');
		expect(mediaProblem(undefined)).toBe('failed');
	});
});

const builtIn = { deviceId: 'mic-1', label: 'iPhone Microphone' };
const headset = { deviceId: 'mic-2', label: 'AirPods' };

describe('listedInputs', () => {
	it("lists each device once, leaving out Chrome's default and communications copies", () => {
		expect(
			listedInputs([
				{ deviceId: 'default', label: 'Default - AirPods' },
				{ deviceId: 'communications', label: 'Communications - AirPods' },
				builtIn,
				headset,
				headset,
				{ deviceId: '', label: '' }
			])
		).toEqual([builtIn, headset]);
	});
});

describe('inputToOpen', () => {
	it('opens the picked device while it is there, else the default', () => {
		expect(inputToOpen([builtIn, headset], 'mic-2')).toBe('mic-2');
		expect(inputToOpen([builtIn], 'mic-2')).toBeUndefined();
		expect(inputToOpen([builtIn, headset], undefined)).toBeUndefined();
	});
});

describe('flipTarget', () => {
	const front = { deviceId: 'cam-1', label: 'Front Camera' };
	const back = { deviceId: 'cam-2', label: 'Back Camera' };
	const ultraWide = { deviceId: 'cam-3', label: 'Back Ultra Wide Camera' };

	it("turns a phone's camera to its other side by facing, whichever back camera there are", () => {
		expect(flipTarget([front, back, ultraWide], { deviceId: 'cam-1', facing: 'user' })).toEqual({
			facing: 'environment'
		});
		expect(flipTarget([front, back], { deviceId: 'cam-2', facing: 'environment' })).toEqual({
			facing: 'user'
		});
	});

	it("goes to a computer's next camera, round to the first", () => {
		expect(flipTarget([front, back], { deviceId: 'cam-1' })).toEqual({ deviceId: 'cam-2' });
		expect(flipTarget([front, back], { deviceId: 'cam-2' })).toEqual({ deviceId: 'cam-1' });
		expect(flipTarget([front, back], {})).toEqual({ deviceId: 'cam-1' });
	});

	it('has nowhere to go with one camera that faces no reported way', () => {
		expect(flipTarget([front], { deviceId: 'cam-1' })).toBeUndefined();
		expect(flipTarget([], {})).toBeUndefined();
	});
});

describe('inputMoved', () => {
	it('moves off a device that went away', () => {
		expect(inputMoved([builtIn, headset], [builtIn], 'mic-2', 'mic-2')).toBe(true);
		expect(inputMoved([builtIn, headset], [builtIn, headset], 'mic-2', 'mic-2')).toBe(false);
	});

	it('follows the default to a headset that was just connected, unless one was picked', () => {
		const before = [{ deviceId: 'default', label: 'Default - iPhone Microphone' }, builtIn];
		const after = [{ deviceId: 'default', label: 'Default - AirPods' }, builtIn, headset];
		expect(inputMoved(before, after, 'mic-1', undefined)).toBe(true);
		expect(inputMoved(before, after, 'mic-1', 'mic-1')).toBe(false);
		// Safari lists no default entry: its first device is the default.
		expect(inputMoved([builtIn], [headset, builtIn], 'mic-1', undefined)).toBe(true);
		expect(inputMoved([builtIn], [builtIn, headset], 'mic-1', undefined)).toBe(false);
	});
});

describe('callPlatform', () => {
	const iphone =
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1';
	const pixel =
		'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
	const ipadDesktop =
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15';

	it('tells Safari, the Home Screen app, Android and computers apart', () => {
		expect(callPlatform({ userAgent: iphone, maxTouchPoints: 5, standalone: false })).toBe(
			'ios-safari'
		);
		expect(callPlatform({ userAgent: iphone, maxTouchPoints: 5, standalone: true })).toBe(
			'ios-app'
		);
		expect(callPlatform({ userAgent: ipadDesktop, maxTouchPoints: 5, standalone: false })).toBe(
			'ios-safari'
		);
		expect(callPlatform({ userAgent: ipadDesktop, maxTouchPoints: 0, standalone: false })).toBe(
			'desktop'
		);
		expect(callPlatform({ userAgent: pixel, maxTouchPoints: 5, standalone: true })).toBe('android');
	});
});
