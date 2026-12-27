import { afterEach, expect, it, vi } from 'vitest';
import { measureCamera, measureProcessor } from './measure-device.ts';

afterEach(() => void vi.restoreAllMocks());

it('finds how large a picture this device makes, from the browser’s own count', async () => {
	expect([480, 720, 1080]).toContain(await measureProcessor());
}, 15_000);

it('reads the camera the call has open, and opens none', async () => {
	const open = vi.spyOn(navigator.mediaDevices, 'getUserMedia');
	const camera = {
		getCapabilities: () => ({ width: { max: 1080 }, height: { max: 1920 } }),
		getSettings: () => ({ width: 480, height: 640 })
	} as unknown as MediaStreamTrack;
	expect(await measureCamera(camera, undefined)).toBe(1080);
	expect(open).not.toHaveBeenCalled();
});

it('closes a camera it opened, and says when there is none', async () => {
	const camera = document.createElement('canvas').captureStream().getVideoTracks()[0];
	const open = vi.spyOn(navigator.mediaDevices, 'getUserMedia');
	open.mockResolvedValueOnce(new MediaStream([camera]));
	expect(await measureCamera(undefined, 'desk')).toEqual(expect.any(Number));
	expect(camera.readyState).toBe('ended');
	open.mockRejectedValueOnce(new DOMException('no', 'NotFoundError'));
	expect(await measureCamera(undefined, undefined)).toBe('none');
});
