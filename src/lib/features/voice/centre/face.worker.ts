/**
 * Finds the faces in a camera's picture with Google's BlazeFace: where they are, never whose. It
 * is small enough that the processor is as quick at it as a graphics chip.
 */
import { FaceDetector } from '@mediapipe/tasks-vision';
import type { FaceBox } from '#lib/core/sync/face-framing.ts';
import { serveFinder, VISION } from '../camera/finder-worker.ts';

serveFinder(
	(model) =>
		FaceDetector.createFromOptions(VISION, {
			baseOptions: { modelAssetPath: model, delegate: 'CPU' },
			runningMode: 'VIDEO'
		}),
	(detector, picture) => ({
		found: detector
			.detectForVideo(picture, performance.now())
			.detections.flatMap(({ boundingBox: box }): FaceBox[] =>
				box
					? [
							{
								x: box.originX / picture.width,
								y: box.originY / picture.height,
								width: box.width / picture.width,
								height: box.height / picture.height
							}
						]
					: []
			)
	})
);
