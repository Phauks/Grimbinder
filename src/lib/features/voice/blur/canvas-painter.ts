/**
 * The blur on a device without a graphics chip, drawn on 2D canvases: all of the picture soft,
 * what's beside the person blurred again without them (else their colours glow round their
 * outline), then the person sharp on top where the mask is.
 */
import { SHRINK } from './pace.ts';
import type { Painter } from './painter.ts';

/** How far past the person's outline is left out of what's behind them, in shrunken pixels. */
const MARGIN = 2;
/** The blur without the person is faint beside them: drawn this often over itself, it isn't. */
const LAYERS = 5;

export class CanvasPainter implements Painter {
	readonly canvas = document.createElement('canvas');
	readonly #out = this.canvas.getContext('2d')!;
	readonly #small = document.createElement('canvas');
	readonly #smaller = document.createElement('canvas');
	readonly #hole = document.createElement('canvas');
	readonly #behind = document.createElement('canvas');
	readonly #person = document.createElement('canvas');
	readonly #mask = document.createElement('canvas');
	#masked = false;
	/** Safari has no canvas filter, so it blurs by shrinking the picture further. */
	readonly #filters = 'filter' in CanvasRenderingContext2D.prototype;

	resize(width: number, height: number): void {
		if (this.canvas.width === width && this.canvas.height === height) return;
		for (const canvas of [this.canvas, this.#person]) {
			canvas.width = width;
			canvas.height = height;
		}
		for (const canvas of [this.#small, this.#hole, this.#behind]) {
			canvas.width = Math.round(width / SHRINK);
			canvas.height = Math.round(height / SHRINK);
		}
		this.#smaller.width = Math.round(width / SHRINK / 4);
		this.#smaller.height = Math.round(height / SHRINK / 4);
	}

	/** Where the person is from now on, or nowhere. */
	mask(mask: ImageData | undefined): void {
		this.#masked = !!mask;
		if (!mask) return;
		this.#mask.width = mask.width;
		this.#mask.height = mask.height;
		this.#mask.getContext('2d')!.putImageData(mask, 0, 0);
	}

	draw(video: HTMLVideoElement): void {
		const { width, height } = this.canvas;
		this.#soften(video, this.#small);
		if (this.#masked) this.#leaveOutPerson(video);
		this.#out.drawImage(this.#small, 0, 0, width, height);
		if (!this.#masked) return;
		const person = this.#person.getContext('2d')!;
		person.globalCompositeOperation = 'copy';
		person.drawImage(this.#mask, 0, 0, width, height);
		person.globalCompositeOperation = 'source-in';
		person.drawImage(video, 0, 0, width, height);
		this.#out.drawImage(this.#person, 0, 0);
	}

	close(): void {}

	/** Lays `from`, shrunk and blurred, over `onto`. */
	#soften(from: CanvasImageSource, onto: HTMLCanvasElement): void {
		const context = onto.getContext('2d')!;
		if (this.#filters) {
			context.filter = `blur(${Math.max(1, onto.width / 60)}px)`;
			context.drawImage(from, 0, 0, onto.width, onto.height);
			context.filter = 'none';
		} else {
			const smaller = this.#smaller.getContext('2d')!;
			smaller.clearRect(0, 0, this.#smaller.width, this.#smaller.height);
			smaller.drawImage(from, 0, 0, this.#smaller.width, this.#smaller.height);
			context.drawImage(this.#smaller, 0, 0, onto.width, onto.height);
		}
	}

	/** Blurs the picture again with the person cut out of it, over the plain blur. */
	#leaveOutPerson(video: HTMLVideoElement): void {
		const { width, height } = this.#small;
		const hole = this.#hole.getContext('2d')!;
		hole.globalCompositeOperation = 'copy';
		hole.drawImage(video, 0, 0, width, height);
		hole.globalCompositeOperation = 'destination-out';
		for (const [x, y] of [
			[-MARGIN, 0],
			[MARGIN, 0],
			[0, -MARGIN],
			[0, MARGIN]
		])
			hole.drawImage(this.#mask, x, y, width, height);
		const behind = this.#behind.getContext('2d')!;
		behind.clearRect(0, 0, width, height);
		this.#soften(this.#hole, this.#behind);
		const small = this.#small.getContext('2d')!;
		for (let i = 0; i < LAYERS; i++) small.drawImage(this.#behind, 0, 0);
	}
}
