import { describe, expect, it } from 'vitest';
import { updateVideoSenderLayerScale, type VideoSimulcastLayer } from './room-voice-codecs.ts';

const layers: VideoSimulcastLayer[] = [
	{ rid: 'large', width: 640, height: 480 },
	{ rid: 'small', width: 240, height: 180 }
];

describe('live video sender orientation in Chromium', () => {
	it('updates real RTCRtpSender simulcast scales after the same canvas track rotates, without removing audio', async () => {
		const canvas = document.createElement('canvas');
		canvas.width = 1920;
		canvas.height = 1080;
		const stream = canvas.captureStream(10);
		const [track] = stream.getVideoTracks();
		const pc = new RTCPeerConnection();
		try {
			const audio = pc.addTransceiver('audio', { direction: 'sendonly' });
			const video = pc.addTransceiver(track, {
				direction: 'sendonly',
				sendEncodings: [
					{ rid: 'large', scaleResolutionDownBy: 1, maxBitrate: 500_000 },
					{ rid: 'small', scaleResolutionDownBy: 1, maxBitrate: 100_000 }
				]
			});
			const initial = track.getSettings();
			expect(initial.width).toBe(1920);
			expect(initial.height).toBe(1080);
			await updateVideoSenderLayerScale(video.sender, initial.width, initial.height, layers);
			expect(video.sender.getParameters().encodings.map((encoding) => encoding.scaleResolutionDownBy)).toEqual([3, 8]);

			// Canvas capture is a real MediaStreamTrack. Changing the canvas dimensions changes
			// the dimensions exposed by getSettings() without replacing that track.
			canvas.width = 720;
			canvas.height = 1280;
			await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
			const rotated = track.getSettings();
			expect(rotated.width).toBe(720);
			expect(rotated.height).toBe(1280);
			await updateVideoSenderLayerScale(video.sender, rotated.width, rotated.height, layers);
			expect(video.sender.getParameters().encodings.map((encoding) => encoding.scaleResolutionDownBy)).toEqual([2, 1280 / 240]);

			// A fresh offer after the video sender update still contains the audio m-line and Opus.
			const offer = await pc.createOffer();
			await pc.setLocalDescription(offer);
			expect(pc.localDescription?.sdp).toMatch(/m=audio/);
			expect(pc.localDescription?.sdp).toMatch(/opus\/48000/);
			expect(track.readyState).toBe('live');
			expect(audio.direction).toBe('sendonly');
			expect(pc.getTransceivers()).toContain(audio);
		} finally {
			for (const item of stream.getTracks()) item.stop();
			pc.close();
		}
	});
});
