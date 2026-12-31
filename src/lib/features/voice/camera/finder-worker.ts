/**
 * The worker's side of picture-finder.ts: Google's MediaPipe (Apache-2.0,
 * static/licences/background-blur.txt) running a model on this device, off the page's thread.
 *
 * The library loads its runtime with `importScripts`, so a worker of it must be built as a classic
 * one, as the build does; under `npm run dev` it can't load, and its finder says it failed.
 */
import loaderUrl from '../../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmUrl from '../../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import type { FinderAnswer, FinderJob } from './finder-protocol.ts';

/** Where the library's runtime is, for `createFromOptions`. */
export const VISION = { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl };

/** Answers each picture with what `find` says; `sent` is what of it to hand over, not copy. */
export function serveFinder<Task, Found>(
	load: (model: string) => Promise<Task>,
	find: (task: Task, picture: ImageBitmap) => { found: Found; sent?: Transferable[] }
): void {
	let loading: Promise<Task> | undefined;

	async function answer(picture: ImageBitmap): Promise<void> {
		try {
			const task = await loading!;
			const from = performance.now();
			const { found, sent = [] } = find(task, picture);
			const answered: FinderAnswer<Found> = { found, cost: performance.now() - from };
			self.postMessage(answered, { transfer: sent });
		} catch (error) {
			const answered: FinderAnswer<Found> = { failed: String(error) };
			self.postMessage(answered);
		} finally {
			picture.close();
		}
	}

	self.onmessage = ({ data }: MessageEvent<FinderJob>) => {
		if ('picture' in data) return void answer(data.picture);
		loading = load(data.model);
		// Said by the first picture's answer.
		loading.catch(() => {});
	};
}
