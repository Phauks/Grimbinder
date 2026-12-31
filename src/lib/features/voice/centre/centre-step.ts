/**
 * Keeps a camera's person in the middle of its picture (M234; Trevor, 2026-12-31: "All but
 * language and drawn faces"): zooms in on their face and follows it. Everyone gets the same
 * picture, as it is cut before it is sent, so it costs the call nothing.
 */
import {
	faceToFollow,
	FaceFollower,
	frameFor,
	lookIn,
	type FaceBox
} from '#lib/core/sync/face-framing.ts';
import type { CameraStep, PictureSize } from '../camera/changed-camera.ts';
import { PictureFinder } from '../camera/picture-finder.ts';
import { centre } from './centre-state.svelte.ts';
import FaceWorker from './face.worker.ts?worker';

export const FACE_MODEL = '/face/blaze_face_short_range.tflite';

/** Six looks a second at most, as the picture only follows slowly, and busy a quarter of the time. */
const gap = (cost: number): number => Math.max(160, cost * 3);

/** A face missed this many looks running has left the part looked in. */
const MISSES = 3;

/** `signs`: whether its person signs now, so their hands stay in the picture. */
export function centreStep(first: PictureSize, signs: () => boolean): CameraStep {
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('2d')!;
	const follower = new FaceFollower();
	let lines = Math.min(first.width, first.height);
	let followed: FaceBox | undefined;
	let look = 0;
	let misses = 0;
	centre.failed = false;

	const finder = new PictureFinder<FaceBox[]>(new FaceWorker(), FACE_MODEL, {
		found: (found, part) => {
			const faces = found.map((face) => ({
				x: part.x + face.x * part.width,
				y: part.y + face.y * part.height,
				width: face.width * part.width,
				height: face.height * part.height
			}));
			const face = faceToFollow(faces, followed);
			look++;
			if (face) {
				if (!followed) look = 0;
				followed = face;
				misses = 0;
				follower.see(frameFor(face, lines, signs()), performance.now());
			} else if (followed && ++misses >= MISSES) {
				followed = undefined;
				look = 0;
			}
		},
		failed: () => (centre.failed = true),
		gap
	});

	return {
		canvas,
		draw(picture, video, { width, height }) {
			if (canvas.width !== width || canvas.height !== height)
				Object.assign(canvas, { width, height });
			lines = Math.min(width, height);
			const { x, y, size } = follower.frame(performance.now());
			context.drawImage(
				picture,
				x * width,
				y * height,
				size * width,
				size * height,
				0,
				0,
				width,
				height
			);
			const part = lookIn(followed, look);
			finder.look(video, { x: part.x, y: part.y, width: part.size, height: part.size });
		},
		close() {
			finder.close();
			centre.failed = false;
		}
	};
}
