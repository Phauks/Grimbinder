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


describe('two-peer browser codec renegotiation', () => {
	it('changes the negotiated video codec and keeps Opus when video is temporarily disabled', async () => {
		const canvas = document.createElement('canvas');
		canvas.width = 640;
		canvas.height = 480;
		const videoStream = canvas.captureStream(10);
		const videoTrack = videoStream.getVideoTracks()[0];
		const audioContext = new AudioContext();
		const oscillator = audioContext.createOscillator();
		const audioDestination = audioContext.createMediaStreamDestination();
		oscillator.connect(audioDestination);
		oscillator.start();
		const audioTrack = audioDestination.stream.getAudioTracks()[0];
		const source = new MediaStream([audioTrack, videoTrack]);
		const senderPc = new RTCPeerConnection();
		const receiverPc = new RTCPeerConnection();
		const sender = senderPc.addTrack(videoTrack, source);
		const audioSender = senderPc.addTrack(audioTrack, source);
		const videoTransceiver = senderPc.getTransceivers().find((item) => item.sender === sender);
		if (!videoTransceiver) throw new Error('Video transceiver was not created');

		const capabilities = RTCRtpSender.getCapabilities('video')?.codecs ?? [];
		const supportedNames = capabilities.map((codec) => codec.mimeType.toLowerCase());
		const advanced = ['video/vp9', 'video/av1'].find((name) => supportedNames.includes(name));
		if (!advanced) {
			oscillator.stop();
			source.getTracks().forEach((track) => track.stop());
			await audioContext.close();
			senderPc.close();
			receiverPc.close();
			return;
		}

		const waitIceGathering = async (pc: RTCPeerConnection) => {
			if (pc.iceGatheringState === 'complete') return;
			await new Promise<void>((resolve) => {
				const changed = () => {
					if (pc.iceGatheringState !== 'complete') return;
					pc.removeEventListener('icegatheringstatechange', changed);
					resolve();
				};
				pc.addEventListener('icegatheringstatechange', changed);
				changed();
			});
		};
		const negotiate = async () => {
			const offer = await senderPc.createOffer();
			await senderPc.setLocalDescription(offer);
			await waitIceGathering(senderPc);
			await receiverPc.setRemoteDescription(senderPc.localDescription!);
			const answer = await receiverPc.createAnswer();
			await receiverPc.setLocalDescription(answer);
			await waitIceGathering(receiverPc);
			await senderPc.setRemoteDescription(receiverPc.localDescription!);
		};
		const waitConnected = async () => {
			if (senderPc.connectionState === 'connected') return;
			await new Promise<void>((resolve, reject) => {
				const timer = setTimeout(() => {
					senderPc.removeEventListener('connectionstatechange', changed);
					reject(new Error('Peer connection did not connect'));
				}, 10_000);
				const changed = () => {
					if (senderPc.connectionState !== 'connected') return;
					clearTimeout(timer);
					senderPc.removeEventListener('connectionstatechange', changed);
					resolve();
				};
				senderPc.addEventListener('connectionstatechange', changed);
				changed();
			});
		};
		const negotiatedVideoCodec = async () => {
			const stats = await sender.getStats();
			for (const report of stats.values()) {
				if (report.type !== 'outbound-rtp' || report.kind !== 'video' || !report.codecId) continue;
				const codec = stats.get(report.codecId);
				if (codec?.type === 'codec') return String(codec.mimeType).toLowerCase();
			}
			return undefined;
		};
		const negotiatedAudioCodec = async () => {
			const stats = await audioSender.getStats();
			for (const report of stats.values()) {
				if (report.type !== 'outbound-rtp' || report.kind !== 'audio' || !report.codecId) continue;
				const codec = stats.get(report.codecId);
				if (codec?.type === 'codec') return String(codec.mimeType).toLowerCase();
			}
			return undefined;
		};
		const waitForCodec = async (read: () => Promise<string | undefined>, expected: string) => {
			const deadline = Date.now() + 3_000;
			let actual: string | undefined;
			do {
				actual = await read();
				if (actual === expected) return actual;
				await new Promise((resolve) => setTimeout(resolve, 50));
			} while (Date.now() < deadline);
			return actual;
		};
		try {
			const vp8 = capabilities.filter((codec) => codec.mimeType.toLowerCase() === 'video/vp8');
			const advancedCodecs = capabilities.filter((codec) => codec.mimeType.toLowerCase() === advanced);
			expect(vp8.length).toBeGreaterThan(0);
			videoTransceiver.setCodecPreferences(vp8);
			await negotiate();
			await waitConnected();
			expect(await waitForCodec(negotiatedVideoCodec, 'video/vp8')).toBe('video/vp8');
			expect(await waitForCodec(negotiatedAudioCodec, 'audio/opus')).toBe('audio/opus');

			videoTransceiver.setCodecPreferences(advancedCodecs);
			await negotiate();
			expect(await waitForCodec(negotiatedVideoCodec, advanced)).toBe(advanced);
			expect((await negotiatedAudioCodec()) ?? '').toBe('audio/opus');

			// Model the room's explicit no-common-video-codec state: remove only video while
			// retaining the audio transceiver, then negotiate again.
			videoTransceiver.direction = 'inactive';
			await negotiate();
			const audioTransceiver = senderPc.getTransceivers().find((item) => item.receiver.track.kind === 'audio');
			expect(audioTransceiver).toBeDefined();
			expect(audioTransceiver?.sender.track).toBe(audioTrack);
			expect(senderPc.localDescription?.sdp).toMatch(/m=audio/);
			expect(senderPc.localDescription?.sdp).toMatch(/opus\/48000/i);
			expect((await negotiatedAudioCodec()) ?? '').toBe('audio/opus');

			videoTransceiver.direction = 'sendonly';
			await negotiate();
			expect((await negotiatedVideoCodec()) ?? '').toBe(advanced);
			expect(senderPc.localDescription?.sdp).toMatch(/opus\/48000/i);
		} finally {
			oscillator.stop();
			source.getTracks().forEach((track) => track.stop());
			await audioContext.close();
			senderPc.close();
			receiverPc.close();
		}
	}, 30_000);
});
