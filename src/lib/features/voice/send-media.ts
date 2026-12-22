/** How this device's microphone and camera go out in a call: which streams, and how big. */
import { cameraCodecs } from '#lib/core/sync/camera-codec.ts';
import type { LocalTrack } from '#lib/core/sync/room-voice-protocol.ts';
import { CAMERA } from '#lib/core/sync/room-voice-pulls.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';

/**
 * Each camera sends two pictures (room-voice-pulls.ts CAMERA): a small one for every tile and
 * seat, 240 by 180 at 12 frames a second, the size of the faces it fills (Trevor, 2026-12-18:
 * "I wanna reduce that"); and a large one, 640 by 480 at 15, sent on only to a phone that shows
 * that face big. The limits are what a call costs. They are half of what VP8 had (100 and 500
 * kbps), where VP9 looked as good on recorded calls (measured 2026-12-22, camera-codec.ts). A
 * camera that gives more is scaled down before sending.
 */
const PICTURES = [
	{ name: CAMERA.small, width: 240, maxBitrate: 50_000, fps: 12 },
	{ name: CAMERA.large, width: 640, maxBitrate: 250_000, fps: 15 }
] as const;
/** A voice needs no more than this (Opus speech); with DTX, silence costs next to nothing. */
const VOICE_BITRATE = 24_000;

/** How much to shrink a camera picture of `width` to `target`; 1 when it is small enough. */
function scaleTo(width: number | undefined, target: number): number {
	return width && width > target ? width / target : 1;
}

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

/** What sends this device's microphone and camera; a camera's two pictures are two senders. */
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
	const width = video?.getSettings().width;
	const pictures = (codecs.length ? PICTURES : []).map(({ name, ...picture }) => {
		const t = pc.addTransceiver(video ?? 'video', {
			direction: 'sendonly',
			sendEncodings: [
				{
					maxBitrate: picture.maxBitrate,
					maxFramerate: picture.fps,
					// A camera turned on later is asked for at 640 wide (call-media.ts).
					scaleResolutionDownBy: scaleTo(width ?? 640, picture.width)
				}
			]
		});
		t.setCodecPreferences(codecs);
		return { name, t };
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
