import { describe, expect, it } from 'vitest';
import {
	assessOutboundVideoHealth,
	reduceVideoEncodingProfile,
	updateCodecRecoveryState,
	summarizeVideoCodecStats,
	updateEncoderOverloadState
} from './room-voice-codec-metrics.ts';

describe('video codec stats', () => {
	it('attributes inbound and outbound video traffic to negotiated codecs', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'codec-vp9', type: 'codec', mimeType: 'video/VP9' },
				{ id: 'codec-opus', type: 'codec', mimeType: 'audio/opus' },
				{
					id: 'in-1',
					type: 'inbound-rtp',
					kind: 'video',
					codecId: 'codec-vp9',
					bytesReceived: 1200,
					framesDecoded: 60,
					framesDropped: 2
				},
				{
					id: 'out-1',
					type: 'outbound-rtp',
					mediaType: 'video',
					codecId: 'codec-vp9',
					bytesSent: 900,
					framesEncoded: 55,
					totalEncodeTime: 0.4
				},
				{
					id: 'audio',
					type: 'outbound-rtp',
					kind: 'audio',
					codecId: 'codec-opus',
					bytesSent: 9999
				}
			])
		).toEqual([
			{
				codec: 'video/vp9',
				inboundBytes: 1200,
				outboundBytes: 900,
				framesDecoded: 60,
				framesDropped: 2,
				framesEncoded: 55,
				totalEncodeTimeSeconds: 0.4
			}
		]);
	});

	it('keeps accounting visible when the browser omits codecId', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'in-1', type: 'inbound-rtp', kind: 'video', bytesReceived: 500 }
			])
		).toMatchObject([{ codec: 'video/unknown', inboundBytes: 500 }]);
	});

	it('ignores non-video and malformed counters', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'codec', type: 'codec', mimeType: 'video/VP8' },
				{ id: 'in', type: 'inbound-rtp', kind: 'video', codecId: 'codec', bytesReceived: NaN }
			])
		).toMatchObject([{ codec: 'video/vp8', inboundBytes: 0 }]);
		expect(summarizeVideoCodecStats([])).toEqual([]);
	});
});


describe('outbound video encoder health', () => {
	it('identifies CPU limitation separately from bandwidth limitation', () => {
		expect(
			assessOutboundVideoHealth([
				{ type: 'outbound-rtp', kind: 'video', framesEncoded: 300, totalEncodeTime: 4.5, qualityLimitationReason: 'cpu' },
				{ type: 'outbound-rtp', kind: 'audio', qualityLimitationReason: 'cpu' }
			])
		).toEqual({
			streams: 1,
			cpuLimited: true,
			bandwidthLimited: false,
			framesEncoded: 300,
			averageEncodeTimePerFrame: 0.015
		});
		expect(
			assessOutboundVideoHealth([
				{ type: 'outbound-rtp', mediaType: 'video', qualityLimitationReason: 'bandwidth' }
			])
		).toMatchObject({ cpuLimited: false, bandwidthLimited: true });
	});

	it('requires three consecutive CPU-limited samples before downgrade', () => {
		const cpu = { streams: 1, cpuLimited: true, bandwidthLimited: false, framesEncoded: 30, averageEncodeTimePerFrame: 0.04 };
		const network = { ...cpu, cpuLimited: false, bandwidthLimited: true };
		const first = updateEncoderOverloadState(0, cpu);
		const second = updateEncoderOverloadState(first.consecutiveCpuLimitedSamples, cpu);
		const third = updateEncoderOverloadState(second.consecutiveCpuLimitedSamples, cpu);
		expect(first.shouldDowngrade).toBe(false);
		expect(second.shouldDowngrade).toBe(false);
		expect(third.shouldDowngrade).toBe(true);
		expect(updateEncoderOverloadState(third.consecutiveCpuLimitedSamples, network)).toEqual({
			consecutiveCpuLimitedSamples: 0,
			shouldDowngrade: false
		});
		expect(updateEncoderOverloadState(2, { ...cpu, streams: 0, cpuLimited: false })).toMatchObject({
			consecutiveCpuLimitedSamples: 0,
			shouldDowngrade: false
		});
	});
});


describe('adaptive video encoding profile', () => {
	it('reduces bitrate, frame rate, and resolution in two cumulative stages', () => {
		const initial = [{ rid: 'h', maxBitrate: 500_000, maxFramerate: 15, scaleResolutionDownBy: 1 }];
		const first = reduceVideoEncodingProfile(initial, 1);
		expect(first).toEqual([{ rid: 'h', maxBitrate: 375_000, maxFramerate: 12, scaleResolutionDownBy: 1.5 }]);
		expect(reduceVideoEncodingProfile(first, 2)).toEqual([
			{ rid: 'h', maxBitrate: 187_500, maxFramerate: 8, scaleResolutionDownBy: 2 }
		]);
	});

	it('preserves unrelated encoding parameters and never raises an existing limit', () => {
		const result = reduceVideoEncodingProfile(
			[{ rid: 'l', active: true, maxBitrate: 80_000, maxFramerate: 10, scaleResolutionDownBy: 2 }],
			1
		);
		expect(result).toEqual([
			{ rid: 'l', active: true, maxBitrate: 60_000, maxFramerate: 10, scaleResolutionDownBy: 2 }
		]);
	});

	it('preserves a disabled encoding bitrate of zero', () => {
		expect(reduceVideoEncodingProfile([{ rid: 'off', maxBitrate: 0 }], 1)).toEqual([
			{ rid: 'off', maxBitrate: 0, maxFramerate: 12, scaleResolutionDownBy: 1.5 }
		]);
	});

	it('does not create a bitrate cap when the browser omitted one', () => {
		expect(reduceVideoEncodingProfile([{ rid: 'h' }], 1)).toEqual([
			{ rid: 'h', maxFramerate: 12, scaleResolutionDownBy: 1.5 }
		]);
	});
});


describe('runtime codec recovery hysteresis', () => {
	it('requires 120 consecutive healthy VP8 samples before probing', () => {
		const first = updateCodecRecoveryState(0, true);
		const beforeThreshold = updateCodecRecoveryState(118, true);
		const atThreshold = updateCodecRecoveryState(119, true);
		expect(first).toEqual({ stableSamples: 1, shouldAttempt: false });
		expect(beforeThreshold).toEqual({ stableSamples: 119, shouldAttempt: false });
		expect(atThreshold).toEqual({ stableSamples: 120, shouldAttempt: true });
	});

	it('resets the healthy period when VP8 stability is interrupted', () => {
		expect(updateCodecRecoveryState(90, false)).toEqual({
			stableSamples: 0,
			shouldAttempt: false
		});
	});
});
