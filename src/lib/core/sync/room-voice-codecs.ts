/**
 * Video codec capability and room-selection primitives.
 *
 * Kept free of browser side effects so the negotiation policy can be tested in Vitest.
 */
export const VIDEO_CODECS = ['av1', 'vp9', 'vp8'] as const;
export type VideoCodec = (typeof VIDEO_CODECS)[number];

export interface VideoCodecParticipant {
	/** Codecs this participant can encode, when it publishes video. */
	send: readonly VideoCodec[];
	/** Codecs this participant can decode, when it receives video. */
	receive: readonly VideoCodec[];
	/** False for listen-only / camera-disabled participants. Defaults to true. */
	sendsVideo?: boolean;
	/** False when this participant will not receive any video. Defaults to true. */
	receivesVideo?: boolean;
}

export interface CodecCapability {
	mimeType?: string;
}

/** Separate local send and receive capabilities for room signaling. */
export interface LocalVideoCodecCapabilities {
	send: VideoCodec[];
	receive: VideoCodec[];
}

/** Reads advertised browser capabilities, conservatively retaining VP8 as baseline. */
export function detectLocalVideoCodecCapabilities(): LocalVideoCodecCapabilities {
	if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpReceiver === 'undefined')
		return { send: ['vp8'], receive: ['vp8'] };
	const sender = RTCRtpSender.getCapabilities?.('video')?.codecs;
	const receiver = RTCRtpReceiver.getCapabilities?.('video')?.codecs;
	return {
		send: sender ? supportedVideoCodecs(sender) : ['vp8'],
		receive: receiver ? supportedVideoCodecs(receiver) : ['vp8']
	};
}

/**
 * Applies one room codec and generic video FEC codecs without SDP munging.
 * RTCRtpCodecCapability does not expose payload types, so RTX apt associations cannot be
 * matched safely here. Omitting RTX is preferable to accidentally pairing it with another
 * codec; the browser and SFU still negotiate the selected primary codec normally.
 */
export function setVideoCodecPreference(
	transceiver: RTCRtpTransceiver,
	selected: VideoCodec,
	direction: 'send' | 'receive'
): boolean {
	const source =
		direction === 'send'
			? RTCRtpSender.getCapabilities?.('video')?.codecs
			: RTCRtpReceiver.getCapabilities?.('video')?.codecs;
	if (!source?.length || typeof transceiver.setCodecPreferences !== 'function') return false;
	const preferred = source.filter(
		(codec) => codec.mimeType?.toLowerCase() === `video/${selected}`
	);
	if (!preferred.length) return false;
	// Auxiliary codecs such as RTX and RED refer to payload types that are not exposed by
	// RTCRtpCodecCapability. Pass only the selected primary codec rather than risk mismatching
	// a repair codec with another primary codec.
	transceiver.setCodecPreferences(preferred);
	return true;
}


export interface VideoEncoderAssessment {
	codec: VideoCodec;
	supported: boolean;
	smooth: boolean;
	powerEfficient: boolean;
	/** Whether this device should publish this codec at the requested profile. */
	suitable: boolean;
	reason: 'unsupported' | 'not-smooth' | 'suitable' | 'unknown';
}

export interface VideoEncodingProfile {
	width: number;
	height: number;
	bitrate: number;
	framerate: number;
}

/** Small structural surface keeps the assessment testable across differing DOM lib versions. */
export interface VideoMediaCapabilities {
	encodingInfo?: (configuration: unknown) => Promise<{
		supported: boolean;
		smooth: boolean;
		powerEfficient: boolean;
	}>;
}

/**
 * Asks the browser whether a concrete WebRTC encoding profile is supported and sustainable.
 * This is advisory: browser implementations may return optimistic values before runtime data
 * exists, so live WebRTC stats must still be used to detect overload.
 */
export async function assessVideoEncoder(
	codec: VideoCodec,
	profile: VideoEncodingProfile,
	mediaCapabilities: VideoMediaCapabilities | undefined =
		typeof navigator !== 'undefined'
			? (navigator.mediaCapabilities as unknown as VideoMediaCapabilities)
			: undefined
): Promise<VideoEncoderAssessment> {
	const unknown = (reason: VideoEncoderAssessment['reason']): VideoEncoderAssessment => ({
		codec, supported: false, smooth: false, powerEfficient: false, suitable: false, reason
	});
	if (!mediaCapabilities?.encodingInfo) return unknown('unknown');
	try {
\t\tconst video = {
\t\t\tcontentType: `video/${codec.toUpperCase()}`,
\t\t\twidth: profile.width,
\t\t\theight: profile.height,
\t\t\tbitrate: profile.bitrate,
\t\t\tframerate: profile.framerate
\t\t};
\t\tlet result: Awaited<ReturnType<NonNullable<VideoMediaCapabilities['encodingInfo']>>>;
\t\ttry {
\t\t\tresult = await mediaCapabilities.encodingInfo({ type: 'webrtc', video });
\t\t} catch {
\t\t\t// Firefox historically exposes the WebRTC query type as "transmission".
\t\t\tresult = await mediaCapabilities.encodingInfo({ type: 'transmission', video });
\t\t}
		if (!result.supported) return { codec, ...result, suitable: false, reason: 'unsupported' };
		if (!result.smooth) return { codec, ...result, suitable: false, reason: 'not-smooth' };
		// Power efficiency is an energy signal, not a real-time smoothness gate. A codec
		// that is supported and smooth remains viable even when software encoding uses more power.
		return { codec, ...result, suitable: true, reason: 'suitable' };
	} catch {
		return unknown('unknown');
	}
}

/**
 * Filters advanced send codecs through a profile-specific encoder preflight.
 * VP8 remains the compatibility baseline; unknown advanced-codec results are not advertised.
 */
export async function assessLocalVideoCodecCapabilities(
	profile: VideoEncodingProfile,
	capabilities: LocalVideoCodecCapabilities = detectLocalVideoCodecCapabilities(),
	mediaCapabilities: VideoMediaCapabilities | undefined =
		typeof navigator !== 'undefined'
			? (navigator.mediaCapabilities as unknown as VideoMediaCapabilities)
			: undefined
): Promise<LocalVideoCodecCapabilities> {
	const assessments = await Promise.all(
		capabilities.send.map((codec) => assessVideoEncoder(codec, profile, mediaCapabilities))
	);
	const suitable = new Set(
		assessments.filter((assessment) => assessment.suitable).map((assessment) => assessment.codec)
	);
	return {
		send: capabilities.send.filter((codec) => codec === 'vp8' || suitable.has(codec)),
		receive: capabilities.receive
	};
}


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

/** Chooses the highest-priority codec that is both common and suitable for this publisher. */
export function selectPublisherVideoCodec(
	roomCodec: VideoCodec,
	assessments: readonly VideoEncoderAssessment[],
	preference: readonly VideoCodec[] = ['av1', 'vp9', 'vp8']
): VideoCodec | undefined {
	const byCodec = new Map(assessments.map((assessment) => [assessment.codec, assessment]));
	return preference.find((codec) => codec === roomCodec && byCodec.get(codec)?.suitable);
}

/** Recognizes only the video codecs Grimbinder is considering. */
export function supportedVideoCodecs(
	capabilities: readonly CodecCapability[] | null | undefined
): VideoCodec[] {
	if (!capabilities) return [];
	const found = new Set<VideoCodec>();
	for (const capability of capabilities) {
		const mime = capability.mimeType?.trim().toLowerCase();
		if (!mime?.startsWith('video/')) continue;
		const name = mime.slice('video/'.length);
		if (VIDEO_CODECS.includes(name as VideoCodec)) found.add(name as VideoCodec);
	}
	return VIDEO_CODECS.filter((codec) => found.has(codec));
}

/** The codecs available in both the local encoder and decoder capability lists. */
export function intersectVideoCodecCapabilities(
	sender: readonly CodecCapability[] | null | undefined,
	receiver: readonly CodecCapability[] | null | undefined
): VideoCodec[] {
	const canSend = new Set(supportedVideoCodecs(sender));
	const canReceive = new Set(supportedVideoCodecs(receiver));
	return VIDEO_CODECS.filter((codec) => canSend.has(codec) && canReceive.has(codec));
}

/**
 * Detects codecs exposed by both local sender and receiver APIs.
 * getCapabilities() is optimistic capability information, not a guarantee that a particular
 * device can sustain real-time encoding; runtime tests remain necessary.
 */
export function detectVideoCodecCapabilities(): VideoCodec[] {
	if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpReceiver === 'undefined') return [];
	const sender = RTCRtpSender.getCapabilities?.('video')?.codecs;
	const receiver = RTCRtpReceiver.getCapabilities?.('video')?.codecs;
	if (!sender || !receiver) return [];
	return intersectVideoCodecCapabilities(sender, receiver);
}

/**
 * Selects one codec shared by every participant who sends or receives video.
 * A listen-only participant still constrains decoding; a camera-disabled participant still
 * constrains decoding if they receive other people's video. Audio-only participants do not.
 */
export function selectRoomVideoCodec(
	participants: readonly VideoCodecParticipant[],
	preference: readonly VideoCodec[] = ['vp9', 'av1', 'vp8']
): VideoCodec | undefined {
	const required = participants.filter(
		(participant) => participant.sendsVideo !== false || participant.receivesVideo !== false
	);
	if (!required.length) return 'vp8';

	return preference.find((codec) =>
		required.every(
			(participant) =>
				(participant.sendsVideo === false || participant.send.includes(codec)) &&
				(participant.receivesVideo === false || participant.receive.includes(codec))
		)
	);
}
