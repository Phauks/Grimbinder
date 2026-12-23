/**
 * Fits a picture someone picked for a clock's hand (clock-file.ts): the empty space round it cut
 * off, and the part of it that can stretch without showing, so its maker sets neither.
 */

/** A picture's pixels, four bytes each, as a canvas gives them. */
export interface Pixels {
	width: number;
	height: number;
	data: Uint8ClampedArray;
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Fainter than this is empty: a drawing's soft edge can reach far past it. */
const FAINT = 8;

/** The part of the picture that isn't see-through; undefined when all of it is. */
export function drawnBox({ width, height, data }: Pixels): Box | undefined {
	let [left, top, right, bottom] = [width, height, -1, -1];
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (data[(y * width + x) * 4 + 3] < FAINT) continue;
			left = Math.min(left, x);
			right = Math.max(right, x);
			top = Math.min(top, y);
			bottom = y;
		}
	}
	if (right < 0) return undefined;
	return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** How different two columns may be and still read as the same, a pixel's channel on average. */
const ALIKE = 6;
/** The least of the picture's width that must be alike to count as its shaft. */
const SHAFT = 0.08;

/** The mean difference between columns `a` and `b`, with see-through pixels counted as nothing. */
function difference({ width, height, data }: Pixels, a: number, b: number): number {
	let sum = 0;
	for (let y = 0; y < height; y++) {
		const [i, j] = [(y * width + a) * 4, (y * width + b) * 4];
		const [alphaA, alphaB] = [data[i + 3], data[j + 3]];
		sum += Math.abs(alphaA - alphaB);
		for (let c = 0; c < 3; c++)
			sum += Math.abs((data[i + c] * alphaA) / 255 - (data[j + c] * alphaB) / 255);
	}
	return sum / (height * 4);
}

/**
 * The pixels at the hand's start and end that must not stretch: all but its longest plain shaft.
 * A hand with no plain part (a sword that narrows all the way) keeps its tip's shape and a little
 * of its start.
 */
export function handEnds(pixels: Pixels): { base: number; tip: number } {
	const { width, height } = pixels;
	let [start, best, bestStart] = [0, 0, 0];
	for (let x = 1; x <= width; x++) {
		if (x < width && difference(pixels, start, x) <= ALIKE) continue;
		if (x - start > best) [best, bestStart] = [x - start, start];
		start = x;
	}
	if (best >= Math.max(2, width * SHAFT)) return { base: bestStart, tip: width - bestStart - best };
	return {
		base: Math.floor(width * 0.1),
		tip: Math.min(Math.round(height * 1.5), Math.floor(width * 0.5))
	};
}
