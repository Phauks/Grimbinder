/**
 * The pictures of its camera a device sends in a call, and how much each is scaled down.
 */
import { CAMERA } from '#lib/core/sync/room-voice-pulls.ts';

/** A picture's or camera's size in pixels. */
interface Size {
	width: number;
	height: number;
}

/**
 * Each camera sends two pictures, each a stream of its own (room-voice-pulls.ts CAMERA): a small
 * one for every tile and seat, 240 by 180 at 12 frames a second, the size of the faces it fills
 * (Trevor, 2026-12-18: "I wanna reduce that"); and a large one, 640 by 480 at 15, sent on only to
 * a phone that shows that face big. The limits are what a call costs. They are half of what they
 * were in VP8 (100 and 500 kbps): measured on recorded calls, VP9 needs about 40% less than VP8
 * for the same picture (2026-12-22, camera-codec.ts). A camera that gives more is scaled down
 * before sending.
 */
export const PICTURES = [
	{ name: CAMERA.small, width: 240, height: 180, maxBitrate: 50_000, fps: 12 },
	{ name: CAMERA.large, width: 640, height: 480, maxBitrate: 250_000, fps: 15 }
] as const;

/** What a camera is asked for (call-media.ts), taken as its size until it says otherwise. */
const ASKED: Size = PICTURES[1];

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
 * Sets the scales again for the camera now on `senders`, one for each of PICTURES in its order:
 * one turned on or switched mid-call is seldom the size the call was joined with. A browser that
 * refuses keeps the scales it has.
 */
export async function fitPictures(
	senders: readonly Pick<RTCRtpSender, 'getParameters' | 'setParameters'>[],
	track: MediaStreamTrack
): Promise<void> {
	await Promise.all(
		senders.map(async (sender, i) => {
			try {
				const parameters = sender.getParameters();
				for (const encoding of parameters.encodings)
					encoding.scaleResolutionDownBy = scaleTo(track.getSettings(), PICTURES[i]);
				await sender.setParameters(parameters);
			} catch (error) {
				console.warn('call pictures', error);
			}
		})
	);
}
