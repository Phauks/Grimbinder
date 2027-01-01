/**
 * Blurs what's behind a camera's person (Trevor, 2026-12-26). Until the person is found, and
 * whenever they can't be, the whole picture is blurred rather than shown.
 */
import type { CameraStep, PictureSize } from '../camera/changed-camera.ts';
import { PictureFinder } from '../camera/picture-finder.ts';
import { blur } from './blur-state.svelte.ts';
import { lookGap, modelFor, STALE_MS } from './pace.ts';
import { makePainter } from './painter.ts';
import SegmentWorker from './segment.worker.ts?worker';
import type { Segmented } from './segment.worker.ts';

export function blurStep({ width, height }: PictureSize): CameraStep {
	const painter = makePainter();
	let foundAt = 0;
	blur.failed = false;
	const finder = new PictureFinder<Segmented>(new SegmentWorker(), modelFor(width, height), {
		found: ({ mask }) => {
			blur.failed = false;
			foundAt = performance.now();
			painter.mask(mask);
		},
		failed: () => {
			blur.failed = true;
			painter.mask(undefined);
		},
		gap: (cost, { chip }) => lookGap(cost, chip)
	});
	return {
		canvas: painter.canvas,
		// The first step always, as what comes after it must never have the sharp room.
		draw(_, video, size) {
			painter.resize(size.width, size.height);
			if (foundAt && performance.now() - foundAt > STALE_MS) painter.mask(undefined);
			painter.draw(video);
			finder.look(video);
		},
		close() {
			finder.close();
			painter.close();
			blur.failed = false;
		}
	};
}
