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

/**
 * The copies of the camera that senders after the first send. A browser gives one track's senders
 * one speed, the slowest any of them asked for, so with the small picture on the same track an
 * enlarged face ran at the small one's 12 a second, and at 6 while its owner was quiet (measured in
 * Chromium, 2026-12-22). A copy has a speed of its own. It also holds the camera, its light on,
 * until it is stopped, so only this file makes and stops them.
 */
const copies = new WeakMap<RTCRtpSender, MediaStreamTrack>();

/** `track` for the `i`th sender: itself for the first, a copy for each one after. */
function trackFor(track: MediaStreamTrack | null | undefined, i: number): MediaStreamTrack | null {
	return track ? (i ? track.clone() : track) : null;
}

/** Notes that `sender` now sends `track`, its `i`th, and stops the copy it sent before. */
function keepCopy(sender: RTCRtpSender, track: MediaStreamTrack | null, i: number): void {
	copies.get(sender)?.stop();
	if (track && i) copies.set(sender, track);
	else copies.delete(sender);
}

/** Stops the copies `senders` send, once their connection is closed. */
export function stopCopies(senders: readonly RTCRtpSender[]): void {
	senders.forEach((sender, i) => keepCopy(sender, null, i));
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
	const pictures = (codecs.length ? PICTURES : []).map((picture, i) => {
		const track = trackFor(video, i);
		const t = pc.addTransceiver(track ?? 'video', {
			direction: 'sendonly',
			sendEncodings: [
				{
					maxBitrate: picture.maxBitrate,
					maxFramerate: picture.fps,
					scaleResolutionDownBy: scaleTo(video?.getSettings(), picture)
				}
			]
		});
		keepCopy(t.sender, track, i);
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

/** Sends `track` from every sender, a copy from each after the first, or nothing at all. */
export async function sendFrom(
	senders: readonly RTCRtpSender[],
	track: MediaStreamTrack | null
): Promise<void> {
	await Promise.all(
		senders.map(async (sender, i) => {
			const sent = trackFor(track, i);
			try {
				await sender.replaceTrack(sent);
			} catch (error) {
				if (i) sent?.stop();
				throw error;
			}
			keepCopy(sender, sent, i);
		})
	);
}
