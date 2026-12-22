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
	payloadType?: number;
	sdpFmtpLine?: string;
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
	const preferred = source.filter((codec) => codec.mimeType?.toLowerCase() === `video/${selected}`);
	if (!preferred.length) return false;
	const payloads = new Set(preferred.map((codec) => codec.payloadType).filter((v): v is number => v !== undefined));
	const repair = source.filter((codec) => {
		const mime = codec.mimeType?.toLowerCase();
		if (mime === 'video/rtx') {
			const apt = /(?:^|;)\s*apt=(\d+)/i.exec(codec.sdpFmtpLine ?? '');
			return !!apt && payloads.has(Number(apt[1]));
		}
		return mime === 'video/ulpfec' || mime === 'video/red';
	});
	transceiver.setCodecPreferences([...preferred, ...repair]);
	return true;
}

/** Recognizes only the video codecs Grimbinder is considering. */
export function supportedVideoCodecs(capabilities: readonly CodecCapability[] | null | undefined): VideoCodec[] {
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
