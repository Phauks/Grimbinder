import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasPainter } from './canvas-painter.ts';
import { GlPainter } from './gl-painter.ts';
import { makePainter, type Painter } from './painter.ts';

const WIDTH = 64;
const HEIGHT = 48;

/** A camera's picture: a checkerboard, red on black above and blue on black below. */
function picture(): HTMLVideoElement {
	const pixels = new ImageData(WIDTH, HEIGHT);
	for (let y = 0; y < HEIGHT; y++)
		for (let x = 0; x < WIDTH; x++) {
			const dark = (Math.floor(x / 4) + Math.floor(y / 4)) % 2;
			const [red, blue] = y < HEIGHT / 2 ? [255, 0] : [0, 255];
			pixels.data.set(dark ? [0, 0, 0, 255] : [red, 0, blue, 255], (y * WIDTH + x) * 4);
		}
	const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
	canvas.getContext('2d')!.putImageData(pixels, 0, 0);
	// The painters only draw from it, which a canvas does as well as a video.
	return canvas as unknown as HTMLVideoElement;
}

/** The person fills the left half. */
function leftHalf(): ImageData {
	const mask = new ImageData(WIDTH, HEIGHT);
	for (let y = 0; y < HEIGHT; y++)
		for (let x = 0; x < WIDTH / 2; x++) mask.data.set([255, 0, 0, 255], (y * WIDTH + x) * 4);
	return mask;
}

function drawn(painter: Painter, mask?: ImageData) {
	painter.resize(WIDTH, HEIGHT);
	painter.mask(mask);
	painter.draw(picture());
	const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
	const context = canvas.getContext('2d')!;
	context.drawImage(painter.canvas, 0, 0);
	return (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
}

/** How much the colour jumps between neighbouring squares, at most, across a stretch of a row. */
function sharpness(at: ReturnType<typeof drawn>, from: number, to: number, y: number): number {
	let most = 0;
	for (let x = from; x + 4 < to; x++)
		most = Math.max(most, Math.abs(at(x, y)[0] - at(x + 4, y)[0]));
	return most;
}

/** Lets the chip painter run here, where graphics are drawn in software and so turned down. */
function pretendThereIsAChip(): void {
	const get = WebGL2RenderingContext.prototype.getParameter;
	vi.spyOn(WebGL2RenderingContext.prototype, 'getParameter').mockImplementation(function (
		this: WebGL2RenderingContext,
		name: number
	) {
		return name === this.RENDERER || name === 0x9246 ? 'A graphics chip' : get.call(this, name);
	});
}

afterEach(() => vi.restoreAllMocks());

describe('drawing the blur', () => {
	it('draws on 2D canvases where graphics are only software', () => {
		expect(makePainter()).toBeInstanceOf(CanvasPainter);
	});

	const painters = {
		'2D canvases': () => new CanvasPainter(),
		'the graphics chip': () => {
			pretendThereIsAChip();
			return GlPainter.create()!;
		}
	};

	for (const [on, make] of Object.entries(painters)) {
		describe(`on ${on}`, () => {
			it('blurs the whole picture while nobody is found, the right way up', () => {
				const at = drawn(make());
				expect(sharpness(at, 0, WIDTH, 10)).toBeLessThan(80);
				const [top, bottom] = [at(32, 4), at(32, HEIGHT - 5)];
				expect(top[0]).toBeGreaterThan(top[2]);
				expect(bottom[2]).toBeGreaterThan(bottom[0]);
			});

			it('keeps the person sharp and blurs what is beside them', () => {
				const at = drawn(make(), leftHalf());
				expect(sharpness(at, 4, 24, 10)).toBeGreaterThan(200);
				expect(sharpness(at, 44, WIDTH, 10)).toBeLessThan(80);
			});
		});
	}
});
