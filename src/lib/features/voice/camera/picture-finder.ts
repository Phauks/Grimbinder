/**
 * Asks a worker (finder-worker.ts) where something is in a camera's picture, one small picture at
 * a time and no faster than it can go. Pictures never leave the device.
 */
import type { FinderAnswer, FinderJob } from './finder-protocol.ts';

/** The longest side of the picture it looks in; the models take about this. */
const LOOK_SIZE = 256;

/** A part of a picture, each side from 0 to 1 of the whole. */
export interface PicturePart {
	x: number;
	y: number;
	width: number;
	height: number;
}

const WHOLE: PicturePart = { x: 0, y: 0, width: 1, height: 1 };

interface Told<Found> {
	/** `part`: where in the picture it looked. */
	found(found: Found, part: PicturePart): void;
	/** It can't run here, and isn't asked again: it wouldn't the next time either. */
	failed(): void;
	/** The wait before the next look, once one took `cost` ms. */
	gap(cost: number, found: Found): number;
}

export class PictureFinder<Found> {
	readonly #worker: Worker;
	#part = WHOLE;
	#looking = false;
	#next = 0;

	constructor(worker: Worker, model: string, told: Told<Found>) {
		this.#worker = worker;
		worker.onmessage = ({ data }: MessageEvent<FinderAnswer<Found>>) => {
			this.#looking = false;
			if ('failed' in data) {
				console.warn('camera picture', data.failed);
				this.#next = Infinity;
				return told.failed();
			}
			this.#next = performance.now() + told.gap(data.cost, data.found);
			told.found(data.found, this.#part);
		};
		worker.onerror = () => told.failed();
		this.#say({ model });
	}

	/** Looks in `part` of the camera's picture now, unless it is still busy or it is too soon. */
	look(video: HTMLVideoElement, part = WHOLE): void {
		if (this.#looking || performance.now() < this.#next) return;
		this.#looking = true;
		this.#part = part;
		void this.#send(video, part);
	}

	close(): void {
		this.#worker.terminate();
	}

	async #send(video: HTMLVideoElement, part: PicturePart): Promise<void> {
		const width = video.videoWidth * part.width;
		const height = video.videoHeight * part.height;
		const scale = LOOK_SIZE / Math.max(width, height);
		try {
			const picture = await createImageBitmap(
				video,
				video.videoWidth * part.x,
				video.videoHeight * part.y,
				width,
				height,
				{ resizeWidth: Math.round(width * scale), resizeHeight: Math.round(height * scale) }
			);
			this.#say({ picture }, [picture]);
		} catch {
			this.#looking = false;
		}
	}

	#say(job: FinderJob, transfer: Transferable[] = []): void {
		this.#worker.postMessage(job, transfer);
	}
}
