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

/** Minimal WebRTC capability surface; avoids depending on DOM lib declarations in worker/test builds. */
export interface VideoCodecTransceiver {
	setCodecPreferences?: (codecs: readonly CodecCapability[]) => void;
}

interface VideoCodecCapabilityApi {
	getCapabilities?: (kind: 'video') => { codecs?: CodecCapability[] } | null;
}

function localVideoCodecApis(): {
	sender: VideoCodecCapabilityApi | undefined;
	receiver: VideoCodecCapabilityApi | undefined;
} {
	const globals = globalThis as typeof globalThis & {
		RTCRtpSender?: VideoCodecCapabilityApi;
		RTCRtpReceiver?: VideoCodecCapabilityApi;
	};
	return { sender: globals.RTCRtpSender, receiver: globals.RTCRtpReceiver };
}

/** Separate local send and receive capabilities for room signaling. */
export interface LocalVideoCodecCapabilities {
	send: VideoCodec[];
	receive: VideoCodec[];
}

/** Reads advertised browser capabilities, conservatively retaining VP8 as baseline. */
export function detectLocalVideoCodecCapabilities(): LocalVideoCodecCapabilities {
	const { sender: senderApi, receiver: receiverApi } = localVideoCodecApis();
	if (!senderApi || !receiverApi) return { send: ['vp8'], receive: ['vp8'] };
	const sender = senderApi.getCapabilities?.('video')?.codecs;
	const receiver = receiverApi.getCapabilities?.('video')?.codecs;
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
	transceiver: VideoCodecTransceiver,
	selected: VideoCodec,
	direction: 'send' | 'receive'
): boolean {
	const { sender, receiver } = localVideoCodecApis();
	const source = direction === 'send'
		? sender?.getCapabilities?.('video')?.codecs
		: receiver?.getCapabilities?.('video')?.codecs;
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
			? (navigator as Navigator & { mediaCapabilities?: VideoMediaCapabilities }).mediaCapabilities
			: undefined
): Promise<VideoEncoderAssessment> {
	const unknown = (reason: VideoEncoderAssessment['reason']): VideoEncoderAssessment => ({
		codec, supported: false, smooth: false, powerEfficient: false, suitable: false, reason
	});
	if (!mediaCapabilities?.encodingInfo) return unknown('unknown');
	try {
		const video = {
			contentType: `video/${codec.toUpperCase()}`,
			width: profile.width,
			height: profile.height,
			bitrate: profile.bitrate,
			framerate: profile.framerate
		};
		let result: Awaited<ReturnType<NonNullable<VideoMediaCapabilities['encodingInfo']>>>;
		try {
			result = await mediaCapabilities.encodingInfo({ type: 'webrtc', video });
		} catch {
			// Firefox historically exposes the WebRTC query type as "transmission".
			result = await mediaCapabilities.encodingInfo({ type: 'transmission', video });
		}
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
	profile: VideoEncodingProfile | readonly VideoEncodingProfile[],
	capabilities: LocalVideoCodecCapabilities = detectLocalVideoCodecCapabilities(),
	mediaCapabilities: VideoMediaCapabilities | undefined =
		typeof navigator !== 'undefined'
			? (navigator.mediaCapabilities as unknown as VideoMediaCapabilities)
			: undefined
): Promise<LocalVideoCodecCapabilities> {
	const profiles: readonly VideoEncodingProfile[] = Array.isArray(profile)
		? profile
		: [profile as VideoEncodingProfile];
	const assessments = await Promise.all(
		capabilities.send.map(async (codec) => {
			const results = await Promise.all(
				profiles.map((candidate) => assessVideoEncoder(codec, candidate, mediaCapabilities))
			);
			return { codec, suitable: results.every((assessment) => assessment.suitable) };
		})
	);
	const suitable = new Set(
		assessments.filter((assessment) => assessment.suitable).map((assessment) => assessment.codec)
	);
	return {
		send: capabilities.send.filter((codec) => codec === 'vp8' || suitable.has(codec)),
		receive: capabilities.receive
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
	const { sender: senderApi, receiver: receiverApi } = localVideoCodecApis();
	if (!senderApi || !receiverApi) return [];
	const sender = senderApi.getCapabilities?.('video')?.codecs;
	const receiver = receiverApi.getCapabilities?.('video')?.codecs;
	if (!sender || !receiver) return [];
	return intersectVideoCodecCapabilities(sender, receiver);
}

/** Scale a camera frame to fit a simulcast layer while preserving portrait or landscape orientation. */
export function videoLayerScale(
	width: number | undefined,
	height: number | undefined,
	targetWidth: number,
	targetHeight: number
): number {
	if (!width || !height) return 1;
	const portrait = height > width;
	const boundedWidth = portrait ? targetHeight : targetWidth;
	const boundedHeight = portrait ? targetWidth : targetHeight;
	return Math.max(1, width / boundedWidth, height / boundedHeight);
}

export interface VideoSimulcastLayer {
	rid: string;
	width: number;
	height: number;
}

/** Recomputes per-layer camera scaling after a camera/device change, preserving sender settings. */
export function scaleVideoEncodingLayers<T extends { rid?: string; scaleResolutionDownBy?: number }>(
	encodings: readonly T[],
	width: number | undefined,
	height: number | undefined,
	layers: readonly VideoSimulcastLayer[]
): T[] {
	if (!width || !height) return encodings.map((encoding) => ({ ...encoding }));
	return encodings.map((encoding, index) => {
		const layer = layers.find((candidate) => candidate.rid === encoding.rid) ?? layers[index];
		return layer
			? { ...encoding, scaleResolutionDownBy: videoLayerScale(width, height, layer.width, layer.height) }
			: { ...encoding };
	});
}

export interface VideoDimensionsState {
	applied?: string;
	pending?: string;
	samples: number;
}

/** Requires stable consecutive dimensions before changing a live sender's simulcast profile. */
export function observeVideoDimensions(
	state: VideoDimensionsState,
	width: number | undefined,
	height: number | undefined,
	requiredSamples = 2
): { state: VideoDimensionsState; shouldApply: boolean } {
	if (!width || !height) return { state, shouldApply: false };
	const dimensions = `${width}x${height}`;
	if (dimensions === state.applied)
		return { state: { ...state, pending: undefined, samples: 0 }, shouldApply: false };
	const next =
		dimensions === state.pending
			? { ...state, samples: state.samples + 1 }
			: { ...state, pending: dimensions, samples: 1 };
	return { state: next, shouldApply: next.samples >= requiredSamples };
}

/** Applies the current camera dimensions to a live sender without changing its other parameters. */
export async function updateVideoSenderLayerScale<
	E extends { rid?: string; scaleResolutionDownBy?: number },
	P extends { encodings: E[] }
>(
	sender: { getParameters(): P; setParameters(parameters: P): Promise<void> },
	width: number | undefined,
	height: number | undefined,
	layers: readonly VideoSimulcastLayer[]
): Promise<boolean> {
	if (!width || !height) return false;
	const parameters = sender.getParameters();
	if (!parameters.encodings.length) return false;
	parameters.encodings = scaleVideoEncodingLayers(parameters.encodings, width, height, layers);
	await sender.setParameters(parameters);
	return true;
}

/** Whether opening camera capture can produce video useful to this room. */
export function shouldCaptureRoomVideo(
	roomCodec: VideoCodec | undefined,
	cameraEnabled: boolean
): boolean {
	return cameraEnabled && roomCodec !== undefined;
}

/** Audio remains forwardable when a room has no shared video codec. */
export function isRoomTrackCompatible(
	roomCodec: VideoCodec | undefined,
	kind: 'audio' | 'video'
): boolean {
	return kind === 'audio' || roomCodec !== undefined;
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
