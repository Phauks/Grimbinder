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
