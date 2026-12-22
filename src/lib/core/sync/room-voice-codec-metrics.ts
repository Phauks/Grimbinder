/**
 * Normalizes the video-related portion of an RTCPeerConnection.getStats() report.
 * Kept pure so codec accounting can be unit-tested with captured/mock RTCStats records.
 */
export interface VideoCodecMetric {
	codec: string;
	inboundBytes: number;
	outboundBytes: number;
	framesDecoded: number;
	framesDropped: number;
	framesEncoded: number;
	totalEncodeTimeSeconds: number;
}

type StatRecord = Record<string, unknown>;

export interface OutboundVideoHealth {
	streams: number;
	cpuLimited: boolean;
	bandwidthLimited: boolean;
	framesEncoded: number;
	averageEncodeTimePerFrame: number | undefined;
}

/** Extracts current outbound video encoder pressure without treating network limits as CPU load. */
export function assessOutboundVideoHealth(stats: readonly StatRecord[]): OutboundVideoHealth {
	const outbound = stats.filter(
		(stat) => stat.type === 'outbound-rtp' && (stat.kind === 'video' || stat.mediaType === 'video')
	);
	let framesEncoded = 0;
	let totalEncodeTime = 0;
	let hasEncodeTime = false;
	let cpuLimited = false;
	let bandwidthLimited = false;
	for (const stat of outbound) {
		framesEncoded += numberOrZero(stat.framesEncoded);
		if (typeof stat.totalEncodeTime === 'number' && Number.isFinite(stat.totalEncodeTime)) {
			totalEncodeTime += stat.totalEncodeTime;
			hasEncodeTime = true;
		}
		cpuLimited ||= stat.qualityLimitationReason === 'cpu';
		bandwidthLimited ||= stat.qualityLimitationReason === 'bandwidth';
	}
	return {
		streams: outbound.length,
		cpuLimited,
		bandwidthLimited,
		framesEncoded,
		averageEncodeTimePerFrame:
			hasEncodeTime && framesEncoded > 0 ? totalEncodeTime / framesEncoded : undefined
	};
}

export interface EncoderOverloadState {
	consecutiveCpuLimitedSamples: number;
	shouldDowngrade: boolean;
}

export interface CodecRecoveryState {
	stableSamples: number;
	shouldAttempt: boolean;
}

/** Requires a long, uninterrupted healthy VP8 period before one advanced-codec probe. */
export function updateCodecRecoveryState(
	previousStableSamples: number,
	eligible: boolean,
	requiredStableSamples = 120
): CodecRecoveryState {
	const stableSamples = eligible ? previousStableSamples + 1 : 0;
	return {
		stableSamples,
		shouldAttempt: eligible && stableSamples >= Math.max(1, requiredStableSamples)
	};
}

/**
 * Requires sustained CPU-limited samples before a codec downgrade. Missing stats and bandwidth
 * limitation reset the streak; bandwidth problems should be handled by bitrate adaptation instead.
 */
export function updateEncoderOverloadState(
	previous: number,
	health: OutboundVideoHealth,
	requiredSamples = 3
): EncoderOverloadState {
	const consecutiveCpuLimitedSamples =
		health.streams > 0 && health.cpuLimited ? previous + 1 : 0;
	return {
		consecutiveCpuLimitedSamples,
		shouldDowngrade: consecutiveCpuLimitedSamples >= Math.max(1, requiredSamples)
	};
}

const numberOrZero = (value: unknown): number =>
	typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** Summarizes inbound/outbound video bytes and frame/encode counters by negotiated codec. */
export function summarizeVideoCodecStats(stats: readonly StatRecord[]): VideoCodecMetric[] {
	const codecs = new Map<string, string>();
	for (const stat of stats) {
		if (stat.type !== 'codec' || typeof stat.id !== 'string') continue;
		if (typeof stat.mimeType !== 'string' || !stat.mimeType.toLowerCase().startsWith('video/')) continue;
		codecs.set(stat.id, stat.mimeType.toLowerCase());
	}

	const totals = new Map<string, VideoCodecMetric>();
	for (const stat of stats) {
		if (stat.type !== 'inbound-rtp' && stat.type !== 'outbound-rtp') continue;
		if (stat.kind !== 'video' && stat.mediaType !== 'video') continue;
		const codec = typeof stat.codecId === 'string' ? codecs.get(stat.codecId) : undefined;
		const name = codec ?? 'video/unknown';
		let metric = totals.get(name);
		if (!metric) {
			metric = {
				codec: name,
				inboundBytes: 0,
				outboundBytes: 0,
				framesDecoded: 0,
				framesDropped: 0,
				framesEncoded: 0,
				totalEncodeTimeSeconds: 0
			};
			totals.set(name, metric);
		}
		if (stat.type === 'inbound-rtp') {
			metric.inboundBytes += numberOrZero(stat.bytesReceived);
			metric.framesDecoded += numberOrZero(stat.framesDecoded);
			metric.framesDropped += numberOrZero(stat.framesDropped);
		} else {
			metric.outboundBytes += numberOrZero(stat.bytesSent);
			metric.framesEncoded += numberOrZero(stat.framesEncoded);
			metric.totalEncodeTimeSeconds += numberOrZero(stat.totalEncodeTime);
		}
	}
	return [...totals.values()].sort((a, b) => a.codec.localeCompare(b.codec));
}


/** Structural subset of RTCRtpEncodingParameters used by the adaptive profile ladder. */
export interface VideoEncodingProfileParameters {
	maxBitrate?: number;
	maxFramerate?: number;
	scaleResolutionDownBy?: number;
}

/**
 * Applies one conservative encoder-load reduction step.
 * Stage two is applied to the already-reduced parameters, making adaptation cumulative.
 */
export function reduceVideoEncodingProfile<T extends VideoEncodingProfileParameters>(
	encodings: readonly T[],
	stage: 1 | 2
): T[] {
	const maxFramerate = stage === 1 ? 12 : 8;
	const minimumScale = stage === 1 ? 1.5 : 2;
	const bitrateFactor = stage === 1 ? 0.75 : 0.5;
	return encodings.map((encoding) => ({
		...encoding,
		...(encoding.maxBitrate !== undefined && {
			maxBitrate: Math.max(0, Math.floor(encoding.maxBitrate * bitrateFactor))
		}),
		maxFramerate: Math.min(encoding.maxFramerate ?? 15, maxFramerate),
		scaleResolutionDownBy: Math.max(encoding.scaleResolutionDownBy ?? 1, minimumScale)
	}));
}
