/**
 * How often the person is found in the camera's picture, and how the models are picked
 * (blurred-camera.ts). Finding them is the costly part, so it runs less often than the picture
 * is drawn, and less often still on a device that is slow at it.
 */

/** Twelve times a second at most, measured cheap enough to keep up with a moving head. */
const SHORTEST_GAP_MS = 80;

/** The wait from one look to the next, when the last one took `cost` ms: busy half the time at most. */
export function lookGap(cost: number): number {
	return Math.max(SHORTEST_GAP_MS, cost * 2);
}

/** A mask older than this no longer says where the person is, so the whole picture is blurred. */
export const STALE_MS = 2000;

/** The model that fits a picture's shape: a phone held upright needs the square one. */
export function modelFor(width: number, height: number): string {
	return width > height
		? '/blur/selfie_segmenter_landscape.tflite'
		: '/blur/selfie_segmenter.tflite';
}

/**
 * How opaque the person is where the model is `confidence` sure of them: its soft edge made
 * narrower, so the background right beside them isn't half sharp.
 */
export function alphaFor(confidence: number): number {
	const t = Math.min(1, Math.max(0, (confidence - 0.3) / 0.4));
	return Math.round(t * t * (3 - 2 * t) * 255);
}
