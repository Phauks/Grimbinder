/**
 * Experimental per-recipient codec publication policy.
 *
 * This is deliberately not wired into room-voice yet. It defines and tests the control-plane
 * contract for a later SFU experiment: publish a VP8 safety variant plus at most one advanced
 * variant, then subscribe each recipient to exactly one compatible publication.
 */
import type { VideoCodec } from './room-voice-codecs.ts';

export interface CodecVariantCapability {
	codec: VideoCodec;
	trackName: string;
	sessionId: string;
	/** Measured or configured target bitrate, in decimal kilobits per second. */
	bitrateKbps: number;
	available?: boolean;
}

export interface CodecVariantRecipient {
	/** Actual receive capability, not merely sender capability. */
	receive: readonly VideoCodec[];
	/** Optional preference order supplied by the product's quality policy. */
	preference?: readonly VideoCodec[];
}

export interface PublisherCodecVariantPlan {
	codecs: VideoCodec[];
	/** Advanced codec selected for the second encoder, if any. */
	advanced?: VideoCodec;
}

/**
 * POC gate: keep VP8 as the compatibility publication and add no more than one advanced
 * encoder. A codec is eligible only when both browser capability and device preflight say so.
 * The caller must separately enforce a device encoder budget and runtime health checks.
 */
export function planPublisherCodecVariants(
	send: readonly VideoCodec[],
	encoderSuitable: readonly VideoCodec[],
	advancedPreference: readonly VideoCodec[] = ['vp9', 'av1']
): PublisherCodecVariantPlan {
	if (!send.includes('vp8')) return { codecs: [] };
	const advanced = advancedPreference.find(
		(codec) => codec !== 'vp8' && send.includes(codec) && encoderSuitable.includes(codec)
	);
	return {
		codecs: advanced ? ['vp8', advanced] : ['vp8'],
		...(advanced && { advanced })
	};
}

/**
 * Select exactly one publication for a recipient. Prefer the recipient's requested codec order,
 * then fall back to VP8. Never return two variants for one camera.
 */
export function selectRecipientCodecVariant(
	variants: readonly CodecVariantCapability[],
	recipient: CodecVariantRecipient
): CodecVariantCapability | undefined {
	const available = variants.filter(
		(variant) =>
			variant.available !== false &&
			Number.isFinite(variant.bitrateKbps) &&
			variant.bitrateKbps > 0 &&
			recipient.receive.includes(variant.codec)
	);
	const preference: readonly VideoCodec[] = recipient.preference ?? ['vp9', 'av1', 'vp8'];
	for (const codec of preference) {
		const match = available.find((variant) => variant.codec === codec);
		if (match) return match;
	}
	return available.find((variant) => variant.codec === 'vp8');
}

export interface CodecEgressEstimate {
	bytes: number;
	gigabytes: number;
	costUsd: number;
	viewerHours: number;
}

/**
 * Estimates SFU egress for one selected variant per viewer.
 * Uses decimal GB and excludes transport overhead; use measured bytes for decisions.
 */
export function estimateCodecVariantEgress(
	selections: readonly CodecVariantCapability[],
	viewerHours: number,
	pricePerGb = 0.05
): CodecEgressEstimate {
	const hours = Number.isFinite(viewerHours) ? Math.max(0, viewerHours) : 0;
	const bytesPerSecond = selections.reduce(
		(total, variant) => total + Math.max(0, variant.bitrateKbps) * 1000 / 8,
		0
	);
	const bytes = bytesPerSecond * 3600 * hours;
	const gigabytes = bytes / 1_000_000_000;
	return {
		bytes,
		gigabytes,
		costUsd: gigabytes * Math.max(0, pricePerGb),
		viewerHours: hours * selections.length
	};
}

/** Savings are positive when the selected-variant plan delivers fewer bytes than the baseline. */
export function compareCodecVariantEgress(
	baseline: readonly CodecVariantCapability[],
	variantSelections: readonly CodecVariantCapability[],
	viewerHours: number,
	pricePerGb = 0.05
): {
	baseline: CodecEgressEstimate;
	variants: CodecEgressEstimate;
	bytesSaved: number;
	costSavedUsd: number;
	savingsRatio: number | undefined;
} {
	const before = estimateCodecVariantEgress(baseline, viewerHours, pricePerGb);
	const after = estimateCodecVariantEgress(variantSelections, viewerHours, pricePerGb);
	return {
		baseline: before,
		variants: after,
		bytesSaved: before.bytes - after.bytes,
		costSavedUsd: before.costUsd - after.costUsd,
		savingsRatio: before.bytes > 0 ? (before.bytes - after.bytes) / before.bytes : undefined
	};
}
