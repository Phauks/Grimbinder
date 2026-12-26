/**
 * Finds the person in a camera's picture, off the page's thread: Google's selfie segmenter run by
 * MediaPipe (Apache-2.0, static/licences/background-blur.txt), on this device, on its graphics
 * chip where it has one. Pictures never leave the device.
 *
 * The library loads its runtime with `importScripts`, so this must be built as a classic worker,
 * as the build does; under `npm run dev` it can't load and the whole picture stays blurred.
 */
import { ImageSegmenter } from '@mediapipe/tasks-vision';
import loaderUrl from '../../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmUrl from '../../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import { alphaFor } from './pace.ts';

/** Sent once, then a picture each time the last one is answered. */
export type SegmentJob = { model: string } | { picture: ImageBitmap };

/** Where the person is, as the alpha of a picture; or that it can't be found. */
export type SegmentAnswer = { mask: ImageData; cost: number } | { failed: string };

let segmenter: Promise<ImageSegmenter> | undefined;

/** A real graphics chip: a drawn-in-software one is slower than the processor's own path. */
function graphicsChip(): boolean {
	return !!new OffscreenCanvas(1, 1).getContext('webgl2', { failIfMajorPerformanceCaveat: true });
}

function create(model: string, delegate: 'GPU' | 'CPU'): Promise<ImageSegmenter> {
	return ImageSegmenter.createFromOptions(
		{ wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
		{
			baseOptions: { modelAssetPath: model, delegate },
			...(delegate === 'GPU' && { canvas: new OffscreenCanvas(1, 1) }),
			runningMode: 'VIDEO',
			outputConfidenceMasks: true,
			outputCategoryMask: false
		}
	);
}

async function load(model: string): Promise<ImageSegmenter> {
	if (!graphicsChip()) return create(model, 'CPU');
	return create(model, 'GPU').catch(() => create(model, 'CPU'));
}

function find(using: ImageSegmenter, picture: ImageBitmap): ImageData {
	let mask: ImageData | undefined;
	using.segmentForVideo(picture, performance.now(), ({ confidenceMasks }) => {
		const found = confidenceMasks?.at(-1);
		if (!found) return;
		const values = found.getAsFloat32Array();
		mask = new ImageData(found.width, found.height);
		for (let i = 0; i < values.length; i++) mask.data[i * 4 + 3] = alphaFor(values[i]);
	});
	if (!mask) throw new Error('no mask');
	return mask;
}

async function answer(picture: ImageBitmap): Promise<void> {
	try {
		const using = await segmenter!;
		const from = performance.now();
		const mask = find(using, picture);
		const sent: SegmentAnswer = { mask, cost: performance.now() - from };
		self.postMessage(sent, { transfer: [mask.data.buffer] });
	} catch (error) {
		const sent: SegmentAnswer = { failed: String(error) };
		self.postMessage(sent);
	} finally {
		picture.close();
	}
}

self.onmessage = ({ data }: MessageEvent<SegmentJob>) => {
	if ('picture' in data) return void answer(data.picture);
	segmenter = load(data.model);
	// Said by the first picture's answer.
	segmenter.catch(() => {});
};
