/** Draws one blurred picture: all of it soft, then the person sharp on top where the mask is. */

/** The background is drawn this many times smaller and blown up again. */
const SHRINK = 4;

export class BlurPainter {
	readonly canvas = document.createElement('canvas');
	readonly #out = this.canvas.getContext('2d')!;
	readonly #small = document.createElement('canvas');
	readonly #smaller = document.createElement('canvas');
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
		this.#small.width = Math.round(width / SHRINK);
		this.#small.height = Math.round(height / SHRINK);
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
		const small = this.#small.getContext('2d')!;
		if (this.#filters) {
			small.filter = `blur(${Math.max(1, this.#small.width / 60)}px)`;
			small.drawImage(video, 0, 0, this.#small.width, this.#small.height);
		} else {
			const smaller = this.#smaller.getContext('2d')!;
			smaller.drawImage(video, 0, 0, this.#smaller.width, this.#smaller.height);
			small.drawImage(this.#smaller, 0, 0, this.#small.width, this.#small.height);
		}
		this.#out.drawImage(this.#small, 0, 0, width, height);
		if (!this.#masked) return;
		const person = this.#person.getContext('2d')!;
		person.globalCompositeOperation = 'copy';
		person.drawImage(this.#mask, 0, 0, width, height);
		person.globalCompositeOperation = 'source-in';
		person.drawImage(video, 0, 0, width, height);
		this.#out.drawImage(this.#person, 0, 0);
	}
}
