import { describe, expect, it } from 'vitest';
import {
	compareCodecVariantEgress,
	estimateCodecVariantEgress,
	planPublisherCodecVariants,
	selectRecipientCodecVariant,
	type CodecVariantCapability
} from './room-voice-multicodec.ts';

const variants: CodecVariantCapability[] = [
	{ codec: 'vp8', trackName: 'camera-vp8', sessionId: 'publisher', bitrateKbps: 500 },
	{ codec: 'vp9', trackName: 'camera-vp9', sessionId: 'publisher', bitrateKbps: 300 },
	{ codec: 'av1', trackName: 'camera-av1', sessionId: 'publisher', bitrateKbps: 220 }
];

describe('multi-codec publication proof-of-concept policy', () => {
	it('keeps VP8 and adds at most one suitable advanced encoder', () => {
		expect(planPublisherCodecVariants(['vp8', 'vp9', 'av1'], ['vp9', 'av1'])).toEqual({
			codecs: ['vp8', 'vp9'],
			advanced: 'vp9'
		});
		expect(planPublisherCodecVariants(['vp8', 'av1'], ['av1'])).toEqual({
			codecs: ['vp8', 'av1'],
			advanced: 'av1'
		});
		expect(planPublisherCodecVariants(['vp8', 'vp9'], [])).toEqual({ codecs: ['vp8'] });
	});

	it('does not start the experiment without a VP8 compatibility publication', () => {
		expect(planPublisherCodecVariants(['vp9'], ['vp9'])).toEqual({ codecs: [] });
	});

	it('selects one compatible publication and prefers VP9 by default', () => {
		expect(selectRecipientCodecVariant(variants, { receive: ['vp8', 'vp9'] })).toEqual(variants[1]);
		expect(selectRecipientCodecVariant(variants, { receive: ['vp8'] })).toEqual(variants[0]);
		expect(selectRecipientCodecVariant(variants, { receive: ['vp8', 'av1'] })).toEqual(variants[2]);
	});

	it('honors recipient preference and skips unavailable or invalid variants', () => {
		const choices = [
			{ ...variants[1], available: false },
			{ ...variants[2], bitrateKbps: 0 },
			variants[0]
		];
		expect(selectRecipientCodecVariant(choices, {
			receive: ['vp8', 'vp9', 'av1'],
			preference: ['av1', 'vp9', 'vp8']
		})).toEqual(variants[0]);
	});

	it('returns no publication when the recipient cannot decode any available variant', () => {
		expect(selectRecipientCodecVariant(variants, { receive: [] })).toBeUndefined();
	});

	it('estimates per-viewer egress using the selected bitrate only', () => {
		const estimate = estimateCodecVariantEgress([variants[1]], 2);
		expect(estimate.bytes).toBe(270_000_000);
		expect(estimate.gigabytes).toBeCloseTo(0.27);
		expect(estimate.costUsd).toBeCloseTo(0.0135);
		expect(estimate.viewerHours).toBe(2);
	});

	it('compares a mixed-capability room against a VP8-only baseline', () => {
		const result = compareCodecVariantEgress(
			[variants[0], variants[0], variants[0]],
			[variants[1], variants[0], variants[2]],
			1
		);
		expect(result.baseline.gigabytes).toBeCloseTo(0.675);
		expect(result.variants.gigabytes).toBeCloseTo(0.459);
		expect(result.bytesSaved).toBe(216_000_000);
		expect(result.savingsRatio).toBeCloseTo(0.32);
	});
});
