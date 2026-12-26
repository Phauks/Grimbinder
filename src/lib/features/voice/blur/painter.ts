/** Draws the blurred camera: on the graphics chip where the device has one. */
import { CanvasPainter } from './canvas-painter.ts';
import { GlPainter } from './gl-painter.ts';

export interface Painter {
	/** The blurred picture. */
	readonly canvas: HTMLCanvasElement;
	resize(width: number, height: number): void;
	/** Where the person is from now on (segment.worker.ts), or nowhere: then all of it is soft. */
	mask(mask: ImageData | undefined): void;
	draw(video: HTMLVideoElement): void;
	/** Lets go of what it draws with: a browser allows only so many on a graphics chip at once. */
	close(): void;
}

export function makePainter(): Painter {
	return GlPainter.create() ?? new CanvasPainter();
}
