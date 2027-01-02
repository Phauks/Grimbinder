import type { PageWords } from './messages.ts';

const SIZE = 100;
let ruler: CanvasRenderingContext2D | null | undefined;

/** How much wider a run is on its page than the same words in the plain font laid over it. */
export function runStretch({ text, width, height }: PageWords): number {
	ruler ??= document.createElement('canvas').getContext('2d');
	if (!ruler || !height) return 1;
	ruler.font = `${SIZE}px sans-serif`;
	const plain = (ruler.measureText(text).width / SIZE) * height;
	return plain && width ? width / plain : 1;
}
