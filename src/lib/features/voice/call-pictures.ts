/**
 * The pictures of its camera a device sends in a call, and how much each is scaled down.
 */
import { LAYERS } from '#lib/core/sync/room-voice-pulls.ts';

/** A picture's or camera's size in pixels. */
interface Size {
	width: number;
	height: number;
}

/**
 * Each camera sends two pictures (room-voice-pulls.ts LAYERS): a small one for every tile and
 * seat, 240 by 180 at 12 frames a second and at most 100 kbps, the size of the faces it fills
 * (Trevor, 2026-12-18: "I wanna reduce that"; Meet sends its small tiles at 80 to 200 kbps,
 * support.google.com/a/answer/1279090); and a large one, 640 by 480 at 15, sent on only to a
 * phone that shows that face big. Two, not three: browsers send at most two pictures of a
 * 640 by 480 camera (libwebrtc simulcast.cc, kSimulcastFormats). A camera that gives more is
 * scaled down before sending.
 */
export const PICTURES = [
	{ rid: LAYERS.large, width: 640, height: 480, maxBitrate: 500_000, fps: 15 },
	{ rid: LAYERS.small, width: 240, height: 180, maxBitrate: 100_000, fps: 12 }
] as const;

/** What a camera is asked for (call-media.ts), taken as its size until it says otherwise. */
const ASKED: Size = PICTURES[0];

/**
 * How much to shrink a camera picture so it fits `box`, given lying down, by both sides; never
 * enlarged. An upright picture (a phone held upright) fits the box turned upright.
 */
export function scaleTo(camera: Partial<Size> | undefined, box: Size): number {
	const { width, height } = camera?.width && camera.height ? (camera as Size) : ASKED;
	const [long, short] = [Math.max(width, height), Math.min(width, height)];
	return Math.max(1, long / box.width, short / box.height);
}

/**
 * Sets the scales again for the camera now on `sender`: one turned on or switched mid-call is
 * seldom the size the call was joined with. A browser that refuses keeps the scales it has.
 */
export async function fitPictures(
	sender: Pick<RTCRtpSender, 'getParameters' | 'setParameters'> | undefined,
	track: MediaStreamTrack
): Promise<void> {
	if (!sender) return;
	try {
		const parameters = sender.getParameters();
		for (const encoding of parameters.encodings) {
			const picture = PICTURES.find(({ rid }) => rid === encoding.rid);
			if (picture) encoding.scaleResolutionDownBy = scaleTo(track.getSettings(), picture);
		}
		await sender.setParameters(parameters);
	} catch (error) {
		console.warn('call pictures', error);
	}
}
