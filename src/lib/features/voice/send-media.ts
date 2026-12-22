/** How this device's microphone and camera go out in a call: which streams, in what format. */
import { cameraCodecs } from '#lib/core/sync/camera-codec.ts';
import type { LocalTrack } from '#lib/core/sync/room-voice-protocol.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { PICTURES, scaleTo } from './call-pictures.ts';

/** A voice needs no more than this (Opus speech); with DTX, silence costs next to nothing. */
const VOICE_BITRATE = 24_000;

/** The codecs cameras use here (camera-codec.ts): none when this browser can't do VP9. */
function codecsHere(): RTCRtpCodec[] {
	if (typeof RTCRtpTransceiver === 'undefined') return [];
	if (!('setCodecPreferences' in RTCRtpTransceiver.prototype)) return [];
	if (!cameraCodecs(RTCRtpSender.getCapabilities('video')?.codecs ?? []).length) return [];
	return cameraCodecs(RTCRtpReceiver.getCapabilities('video')?.codecs ?? []);
}

/** Whether this browser can send and show cameras in a call; if not, it has voice only. */
export function camerasHere(): boolean {
	return codecsHere().length > 0;
}

/** What sends this device's microphone and camera, a camera from one for each of PICTURES. */
export type Senders = Record<MediaKind, RTCRtpSender[]>;

export interface Sending {
	senders: Senders;
	/** What the room is told of each stream, once the offer is made. */
	tracks(): LocalTrack[];
}

/**
 * Adds this device's streams to `pc`, before its offer. A place for the camera is always made,
 * so it can be turned on later without a new offer, unless this browser can't send one.
 */
export function sendMedia(
	pc: RTCPeerConnection,
	audio: MediaStreamTrack | undefined,
	video: MediaStreamTrack | undefined
): Sending {
	const voice = pc.addTransceiver(audio ?? 'audio', {
		direction: 'sendonly',
		sendEncodings: [{ maxBitrate: VOICE_BITRATE }]
	});
	const codecs = codecsHere();
	const pictures = (codecs.length ? PICTURES : []).map((picture) => {
		const t = pc.addTransceiver(video ?? 'video', {
			direction: 'sendonly',
			sendEncodings: [
				{
					maxBitrate: picture.maxBitrate,
					maxFramerate: picture.fps,
					scaleResolutionDownBy: scaleTo(video?.getSettings(), picture)
				}
			]
		});
		t.setCodecPreferences(codecs);
		return { name: picture.name, t };
	});
	return {
		senders: { audio: [voice.sender], video: pictures.map(({ t }) => t.sender) },
		tracks: () => [
			{ mid: voice.mid ?? '', name: 'mic', kind: 'audio' },
			...pictures.map(({ name, t }) => ({ mid: t.mid ?? '', name, kind: 'video' as const }))
		]
	};
}

/** Sends `track` from every sender, or nothing at all. */
export async function sendFrom(
	senders: readonly RTCRtpSender[],
	track: MediaStreamTrack | null
): Promise<void> {
	await Promise.all(senders.map((sender) => sender.replaceTrack(track)));
}
