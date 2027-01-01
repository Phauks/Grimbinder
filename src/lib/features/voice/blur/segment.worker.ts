/**
 * Finds the person in a camera's picture with Google's selfie segmenter, on this device's graphics
 * chip where it has one.
 */
import { ImageSegmenter } from '@mediapipe/tasks-vision';
import { serveFinder, VISION } from '../camera/finder-worker.ts';
import { chipContext } from '../camera/graphics-chip.ts';
import { alphaFor } from './pace.ts';

/**
 * Where the person is, as a picture whose red says how sure the model is and whose alpha is the
 * edge to draw them with (alphaFor), and whether a graphics chip found them.
 */
export type Segmented = { mask: ImageData; chip: boolean };

type Loaded = { segmenter: ImageSegmenter; chip: boolean };

function create(model: string, delegate: 'GPU' | 'CPU'): Promise<ImageSegmenter> {
	return ImageSegmenter.createFromOptions(VISION, {
		baseOptions: { modelAssetPath: model, delegate },
		...(delegate === 'GPU' && { canvas: new OffscreenCanvas(1, 1) }),
		runningMode: 'VIDEO',
		outputConfidenceMasks: true,
		outputCategoryMask: false
	});
}

async function load(model: string): Promise<Loaded> {
	const onProcessor = async () => ({ segmenter: await create(model, 'CPU'), chip: false });
	if (!chipContext(new OffscreenCanvas(1, 1))) return onProcessor();
	return create(model, 'GPU').then((segmenter) => ({ segmenter, chip: true }), onProcessor);
}

function find({ segmenter, chip }: Loaded, picture: ImageBitmap) {
	let mask: ImageData | undefined;
	segmenter.segmentForVideo(picture, performance.now(), ({ confidenceMasks }) => {
		const found = confidenceMasks?.at(-1);
		if (!found) return;
		const values = found.getAsFloat32Array();
		mask = new ImageData(found.width, found.height);
		for (let i = 0; i < values.length; i++) {
			mask.data[i * 4] = Math.round(values[i] * 255);
			mask.data[i * 4 + 3] = alphaFor(values[i]);
		}
	});
	if (!mask) throw new Error('no mask');
	return { found: { mask, chip } satisfies Segmented, sent: [mask.data.buffer] };
}

serveFinder(load, find);
