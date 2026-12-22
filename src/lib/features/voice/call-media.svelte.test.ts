import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaOpenError, openTrack } from './call-media.ts';

describe('opening a selected media input', () => {
	afterEach(() => vi.restoreAllMocks());

	it('requests the exact selected camera without changing microphone constraints', async () => {
		const canvas = document.createElement('canvas');
		canvas.width = 640;
		canvas.height = 480;
		const stream = canvas.captureStream();
		const [cameraTrack] = stream.getVideoTracks();
		const getUserMedia = vi
			.spyOn(navigator.mediaDevices, 'getUserMedia')
			.mockResolvedValue(new MediaStream([cameraTrack]));

		try {
			const opened = await openTrack('video', 'external-camera-7');
			expect(opened).toBe(cameraTrack);
			expect(getUserMedia).toHaveBeenCalledTimes(1);
			expect(getUserMedia).toHaveBeenCalledWith({
				audio: false,
				video: expect.objectContaining({
					deviceId: { exact: 'external-camera-7' },
					width: { ideal: 640 },
					height: { ideal: 480 }
				})
			});
		} finally {
			stream.getTracks().forEach((track) => track.stop());
		}
	});

	it('does not silently switch to the default input when the chosen device disappears', async () => {
		const getUserMedia = vi
			.spyOn(navigator.mediaDevices, 'getUserMedia')
			.mockRejectedValue(new DOMException('Selected camera is unavailable', 'OverconstrainedError'));

		await expect(openTrack('video', 'removed-camera')).rejects.toMatchObject({
			problem: 'gone',
			kinds: ['video']
		});
		expect(getUserMedia).toHaveBeenCalledTimes(1);
		expect(getUserMedia).toHaveBeenCalledWith({
			audio: false,
			video: expect.objectContaining({ deviceId: { exact: 'removed-camera' } })
		});
	});
});
