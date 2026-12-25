/** A decoded picture made as small as the checker's model reads it. */

/** The side of the square the model was trained on. */
export const MODEL_SIDE = 224;

/** A decoded picture: four bytes a pixel, row by row. */
export interface Pixels {
	data: Uint8ClampedArray;
	width: number;
	height: number;
}

/** Red, green and blue from 0 to 1, each small square the average of what it covers. */
export function shrink({ data, width, height }: Pixels, side = MODEL_SIDE): Float32Array {
	const out = new Float32Array(side * side * 3);
	/** Where a small square starts and ends on the picture, at least one pixel wide. */
	const span = (at: number, length: number): [number, number] => {
		const start = Math.floor((at * length) / side);
		return [start, Math.max(start + 1, Math.floor(((at + 1) * length) / side))];
	};
	for (let y = 0; y < side; y++) {
		const [top, bottom] = span(y, height);
		for (let x = 0; x < side; x++) {
			const [left, right] = span(x, width);
			let [red, green, blue] = [0, 0, 0];
			for (let row = top; row < bottom; row++) {
				for (let column = left; column < right; column++) {
					const pixel = (row * width + column) * 4;
					red += data[pixel];
					green += data[pixel + 1];
					blue += data[pixel + 2];
				}
			}
			const full = (bottom - top) * (right - left) * 255;
			out.set([red / full, green / full, blue / full], (y * side + x) * 3);
		}
	}
	return out;
}
