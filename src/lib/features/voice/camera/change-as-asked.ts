/**
 * Changes a camera's picture as its owner asked: blurred first, then cut round their face. Loaded
 * only once one of them is on (call-media.ts), as most calls never need it.
 */
import { blurStep } from '../blur/blur-step.ts';
import { callSettings } from '../call-settings.svelte.ts';
import { centreStep } from '../centre/centre-step.ts';
import { changedCamera, type PictureSize } from './changed-camera.ts';

/** What was on when the camera opened, one of them at least. */
export function changeAsAsked(
	camera: MediaStreamTrack,
	{ blur, centre }: { blur: boolean; centre: boolean }
): Promise<MediaStreamTrack> {
	return changedCamera(camera, [
		...(blur ? [blurStep] : []),
		...(centre ? [(size: PictureSize) => centreStep(size, () => callSettings.current.signs)] : [])
	]);
}
