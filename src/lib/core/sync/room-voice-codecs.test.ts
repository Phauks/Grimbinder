import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	assessVideoEncoder,
	assessLocalVideoCodecCapabilities,
	detectLocalVideoCodecCapabilities,
	selectPublisherVideoCodec,
	intersectVideoCodecCapabilities,
	setVideoCodecPreference,
	selectRoomVideoCodec,
	isRoomTrackCompatible,
	shouldCaptureRoomVideo,
	videoLayerScale,
	scaleVideoEncodingLayers,
	observeVideoDimensions,
	supportedVideoCodecs,
	type VideoCodecParticipant,
	type VideoCodecTransceiver
} from './room-voice-codecs.ts';


describe('per-device video encoder suitability', () => {
	const profile = { width: 640, height: 480, bitrate: 500_000, framerate: 15 };

	it('marks a codec suitable when supported and smooth, regardless of power efficiency', async () => {
		const assessment = await assessVideoEncoder('av1', profile, {
			encodingInfo: async () => ({
				supported: true,
				smooth: true,
				powerEfficient: false
			})
		});
		expect(assessment).toMatchObject({
			codec: 'av1', suitable: true, reason: 'suitable'
		});
	});

	it('keeps VP8 as baseline and excludes advanced codecs with unknown performance', async () => {
		const capabilities = {
			send: ['av1', 'vp9', 'vp8'] as ('av1' | 'vp9' | 'vp8')[],
			receive: ['av1', 'vp9', 'vp8'] as ('av1' | 'vp9' | 'vp8')[]
		};
		const result = await assessLocalVideoCodecCapabilities(profile, capabilities, {
			encodingInfo: async (configuration) => ({
				supported: (configuration as { video: { contentType: string } }).video.contentType !== 'video/AV1',
				smooth: true,
				powerEfficient: false
			})
		});
		expect(result).toEqual({ send: ['vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] });
	});

	it('requires advanced codecs to be smooth at both simulcast layers in landscape and portrait', async () => {
		const result = await assessLocalVideoCodecCapabilities(
			[
				profile,
				{ width: 240, height: 180, bitrate: 100_000, framerate: 12 },
				{ width: 480, height: 640, bitrate: 500_000, framerate: 15 },
				{ width: 180, height: 240, bitrate: 100_000, framerate: 12 }
			],
			{ send: ['av1', 'vp9', 'vp8'], receive: ['vp8'] },
			{
				encodingInfo: async (configuration) => ({
					supported: true,
					smooth: (configuration as { video: { width: number; height: number } }).video.height !== 640,
					powerEfficient: true
				})
			}
		);
		expect(result.send).toEqual(['vp8']);
	});

	it('rejects codecs that are supported but not smooth at the requested profile', async () => {
		const assessment = await assessVideoEncoder('av1', profile, {
			encodingInfo: async () => ({
				supported: true,
				smooth: false,
				powerEfficient: false
			})
		});
		expect(assessment).toMatchObject({
			codec: 'av1', supported: true, suitable: false, reason: 'not-smooth'
		});
	});

	it('retries the legacy transmission query type when webrtc is rejected', async () => {
		const types: string[] = [];
		const assessment = await assessVideoEncoder('vp9', profile, {
			encodingInfo: async (configuration) => {
				const type = (configuration as { type: string }).type;
				types.push(type);
				if (type === 'webrtc') throw new Error('legacy browser spelling');
				return { supported: true, smooth: true, powerEfficient: false };
			}
		});
		expect(types).toEqual(['webrtc', 'transmission']);
		expect(assessment).toMatchObject({ suitable: true, reason: 'suitable' });
	});

	it('handles missing or failing MediaCapabilities without blocking voice', async () => {
		await expect(assessVideoEncoder('vp9', profile, undefined)).resolves.toMatchObject({
			codec: 'vp9', suitable: false, reason: 'unknown'
		});
		await expect(assessVideoEncoder('av1', profile, {
			encodingInfo: async () => { throw new Error('unsupported profile'); }
		})).resolves.toMatchObject({ suitable: false, reason: 'unknown' });
	});

	it('does not select a publisher codec that fails its performance assessment', () => {
		const assessments = [
			{ codec: 'av1' as const, supported: true, smooth: false, powerEfficient: false, suitable: false, reason: 'not-smooth' as const },
			{ codec: 'vp9' as const, supported: true, smooth: true, powerEfficient: true, suitable: true, reason: 'suitable' as const }
		];
		expect(selectPublisherVideoCodec('vp9', assessments)).toBe('vp9');
		expect(selectPublisherVideoCodec('av1', assessments)).toBeUndefined();
	});
});

describe('orientation-aware simulcast scaling', () => {
	it('fits landscape and portrait sources within correspondingly rotated layer bounds', () => {
		expect(videoLayerScale(1920, 1080, 640, 480)).toBe(3);
		expect(videoLayerScale(1080, 1920, 640, 480)).toBe(3);
		expect(videoLayerScale(480, 640, 640, 480)).toBe(1);
		expect(videoLayerScale(640, 480, 640, 480)).toBe(1);
	});

	it('does not upscale small sources and tolerates unavailable track dimensions', () => {
		expect(videoLayerScale(320, 240, 640, 480)).toBe(1);
		expect(videoLayerScale(undefined, undefined, 640, 480)).toBe(1);
	});

	it('recalculates each simulcast layer after a camera orientation or resolution change', () => {
		const layers = [
			{ rid: 'large', width: 640, height: 480 },
			{ rid: 'small', width: 240, height: 180 }
		];
		const encodings = [
			{ rid: 'large', maxBitrate: 500_000, scaleResolutionDownBy: 1 },
			{ rid: 'small', maxBitrate: 100_000, scaleResolutionDownBy: 1 }
		];
		expect(scaleVideoEncodingLayers(encodings, 1080, 1920, layers)).toEqual([
			{ rid: 'large', maxBitrate: 500_000, scaleResolutionDownBy: 3 },
			{ rid: 'small', maxBitrate: 100_000, scaleResolutionDownBy: 8 }
		]);
	});

	it('preserves encoding parameters when camera dimensions are unavailable', () => {
		const encodings = [{ rid: 'large', maxBitrate: 500_000, scaleResolutionDownBy: 1.5 }];
		expect(scaleVideoEncodingLayers(encodings, undefined, undefined, [
			{ rid: 'large', width: 640, height: 480 }
		])).toEqual(encodings);
	});

	it('requires two consecutive readings before applying changed camera dimensions', () => {
		const initial = { applied: '1920x1080', samples: 0 };
		const first = observeVideoDimensions(initial, 720, 1280);
		expect(first.shouldApply).toBe(false);
		expect(first.state).toEqual({ applied: '1920x1080', pending: '720x1280', samples: 1 });
		const second = observeVideoDimensions(first.state, 720, 1280);
		expect(second.shouldApply).toBe(true);
		expect(second.state.samples).toBe(2);
		const stable = observeVideoDimensions({ applied: '720x1280', samples: 0 }, 720, 1280);
		expect(stable.shouldApply).toBe(false);
		expect(stable.state).toEqual({ applied: '720x1280', pending: undefined, samples: 0 });
	});

	it('resets the pending rotation observation when dimensions change again', () => {
		const first = observeVideoDimensions({ applied: '1920x1080', samples: 0 }, 720, 1280);
		const changed = observeVideoDimensions(first.state, 1280, 720);
		expect(changed.shouldApply).toBe(false);
		expect(changed.state).toEqual({ applied: '1920x1080', pending: '1280x720', samples: 1 });
	});
});

describe('room voice video codecs', () => {
	it('recognizes supported video MIME types, case-insensitively', () => {
		expect(
			supportedVideoCodecs([
				{ mimeType: 'video/VP8' },
				{ mimeType: 'video/VP9' },
				{ mimeType: 'video/AV1' },
				{ mimeType: 'audio/opus' },
				{ mimeType: 'video/h264' },
				{ mimeType: 'video/vp9' }
			])
		).toEqual(['av1', 'vp9', 'vp8']);
	});

	it('returns no capabilities when the browser does not expose a capability list', () => {
		expect(supportedVideoCodecs(undefined)).toEqual([]);
		expect(supportedVideoCodecs(null)).toEqual([]);
	});

	it('intersects encoder and decoder capability lists', () => {
		expect(
			intersectVideoCodecCapabilities(
				[{ mimeType: 'video/av1' }, { mimeType: 'video/vp9' }, { mimeType: 'video/vp8' }],
				[{ mimeType: 'video/vp9' }, { mimeType: 'video/vp8' }]
			)
		).toEqual(['vp9', 'vp8']);
		expect(intersectVideoCodecCapabilities(undefined, [{ mimeType: 'video/vp8' }])).toEqual([]);
	});

	it('selects the preferred common codec', () => {
		const everyone: VideoCodecParticipant[] = [
			{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
			{ send: ['vp9', 'vp8'], receive: ['vp9', 'vp8'] }
		];
		expect(selectRoomVideoCodec(everyone)).toBe('vp9');
	});

	it('requires both encoder and decoder support where a participant uses video', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: ['av1', 'vp8'], receive: ['vp9', 'vp8'] }
			])
		).toBe('vp8');
	});

	it('lets a listen-only participant constrain receive compatibility without requiring an encoder', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: [], receive: ['vp9', 'vp8'], sendsVideo: false }
			])
		).toBe('vp9');
	});

	it('does not constrain the room when a participant neither sends nor receives video', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: [], receive: [], sendsVideo: false, receivesVideo: false }
			])
		).toBe('vp9');
	});

	it('falls back to VP8 when advanced codecs are not common', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: ['vp8'], receive: ['vp8'] }
			])
		).toBe('vp8');
	});

	it('returns undefined when there is no common codec instead of guessing', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1'], receive: ['av1'] },
				{ send: ['vp8'], receive: ['vp8'] }
			])
		).toBeUndefined();
	});

	it('does not capture video without a shared room codec, and restores camera eligibility when one returns', () => {
		expect(shouldCaptureRoomVideo(undefined, true)).toBe(false);
		expect(shouldCaptureRoomVideo('vp8', true)).toBe(true);
		expect(shouldCaptureRoomVideo('vp9', false)).toBe(false);
	});

	it('keeps audio subscriptions while disabling video when no codec is shared', () => {
		expect(isRoomTrackCompatible(undefined, 'audio')).toBe(true);
		expect(isRoomTrackCompatible(undefined, 'video')).toBe(false);
		expect(isRoomTrackCompatible('vp8', 'video')).toBe(true);
	});

	it('uses VP8 for a room with no video participants', () => {
		expect(selectRoomVideoCodec([])).toBe('vp8');
	});
});

describe('browser codec preference application', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('advertises separate send and receive capabilities with VP8 as API fallback', () => {
		vi.stubGlobal('RTCRtpSender', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP9' }, { mimeType: 'video/VP8' }] })
		});
		vi.stubGlobal('RTCRtpReceiver', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP8' }] })
		});
		expect(detectLocalVideoCodecCapabilities()).toEqual({ send: ['vp9', 'vp8'], receive: ['vp8'] });
	});

	it('sets only the selected primary codec when auxiliary payload associations are unavailable', () => {
		const codecs = [
			{ mimeType: 'video/VP8', payloadType: 96 },
			{ mimeType: 'video/rtx', payloadType: 97, sdpFmtpLine: 'apt=96' },
			{ mimeType: 'video/VP9', payloadType: 98 },
			{ mimeType: 'video/rtx', payloadType: 99, sdpFmtpLine: 'apt=98' },
			{ mimeType: 'video/ulpfec', payloadType: 100 }
		];
		vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs }) });
		const setCodecPreferences = vi.fn();
		const transceiver = { setCodecPreferences } as unknown as VideoCodecTransceiver;
		expect(setVideoCodecPreference(transceiver, 'vp9', 'send')).toBe(true);
		expect(setCodecPreferences).toHaveBeenCalledWith([codecs[2]]);
	});

	it('does not silently claim a codec was applied when it is unavailable', () => {
		vi.stubGlobal('RTCRtpSender', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP8' }] })
		});
		const setCodecPreferences = vi.fn();
		const transceiver = { setCodecPreferences } as unknown as RTCRtpTransceiver;
		expect(setVideoCodecPreference(transceiver, 'av1', 'send')).toBe(false);
		expect(setCodecPreferences).not.toHaveBeenCalled();
	});
});
