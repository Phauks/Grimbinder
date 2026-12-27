/**
 * The pictures of its camera a device sends in a call, and how much each is scaled down.
 */
import type { Lines } from '#lib/core/sync/call-upload.ts';
import { fastestFramerate } from '#lib/core/sync/quiet-picture.ts';
import { CAMERA } from '#lib/core/sync/room-voice-pulls.ts';

/** A picture's or camera's size in pixels. */
interface Size {
	width: number;
	height: number;
}

/**
 * Each camera sends two pictures, each a stream of its own (room-voice-pulls.ts CAMERA): a small
 * one for every tile and seat, 240 by 180, the size of the faces it fills (Trevor, 2026-12-18:
 * "I wanna reduce that"), at 12 frames a second here and faster or slower as its owner talks
 * (quiet-picture.ts); and a large one, 640 by 480 at 15, sent on only to a phone that shows that
 * face big. The limits are what a call costs. They are half of what they
 * were in VP8 (100 and 500 kbps): measured on recorded calls, VP9 needs about 40% less than VP8
 * for the same picture (2026-12-22, camera-codec.ts). A camera that gives more is scaled down
 * before sending.
 */
export const PICTURES = [
	{ name: CAMERA.small, width: 240, height: 180, maxBitrate: 50_000, fps: 12 },
	{ name: CAMERA.large, width: 640, height: 480, maxBitrate: 250_000, fps: 15 }
] as const;

/**
 * The large picture in a game with Pro, once someone shows that face big (`voice-large`): 720 lines
 * at 30 a second, in the same shape as the others so no face changes its frame. 600 kbps in VP9
 * looks like 1,000 in VP8, and sends about 630 with what the network adds (measured 2026-12-22).
 */
export const HD = { width: 960, height: 720, maxBitrate: 600_000, fps: 30 } as const;

/**
 * The largest picture there is, on someone's own computer only (Trevor, 2026-12-27: "Allow up to
 * 1080p"). Twice the data of HD, or the extra lines would show nothing more (measured that day).
 */
export const FULL = { width: 1440, height: 1080, maxBitrate: 1_200_000, fps: 30 } as const;

/** The large picture with this many lines. */
export const LARGE_PICTURES = { 480: PICTURES[1], 720: HD, 1080: FULL } as const satisfies Record<
	Lines,
	unknown
>;

const LARGE = PICTURES.findIndex((picture) => picture.name === CAMERA.large);

/** What a camera is asked for to send a large picture of `lines`, and the fastest small one. */
export function cameraSize(lines: Lines): Size & { fps: number } {
	const { width, height, fps } = LARGE_PICTURES[lines];
	return { width, height, fps: Math.max(fps, fastestFramerate(PICTURES[0].fps)) };
}

/** Taken as a camera's size until it says otherwise. */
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
 * one turned on or switched mid-call is seldom the size the call was joined with. The large one
 * has `lines`; the small one's limits are own-picture.ts's to set. A browser that refuses
 * keeps what it has.
 */
export async function fitPictures(
	senders: readonly Pick<RTCRtpSender, 'getParameters' | 'setParameters'>[],
	track: MediaStreamTrack,
	lines: Lines = 480
): Promise<void> {
	await Promise.all(
		senders.map(async (sender, i) => {
			try {
				const picture = i === LARGE ? LARGE_PICTURES[lines] : PICTURES[i];
				const parameters = sender.getParameters();
				for (const encoding of parameters.encodings) {
					encoding.scaleResolutionDownBy = scaleTo(track.getSettings(), picture);
					if (i !== LARGE) continue;
					encoding.maxBitrate = picture.maxBitrate;
					encoding.maxFramerate = picture.fps;
				}
				await sender.setParameters(parameters);
			} catch (error) {
				console.warn('call pictures', error);
			}
		})
	);
}
