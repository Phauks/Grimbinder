import { describe, expect, it } from 'vitest';
import { fromBase64 } from '../../src/lib/core/codes/base64.ts';
import { checkPicture } from './checker.ts';
import jpeg from './samples/sample.jpg';
import webp from './samples/sample.webp';
import { shrink } from './shrink.ts';
import { pictureHead } from './size.ts';

/** The start of a PNG that says it is this large, and holds nothing. */
function png(width: number, height: number): ArrayBuffer {
	const view = new DataView(new ArrayBuffer(33));
	[...'\x89PNG\r\n\x1a\n\0\0\0\rIHDR'].forEach((letter, i) =>
		view.setUint8(i, letter.charCodeAt(0))
	);
	view.setUint32(16, width);
	view.setUint32(20, height);
	return view.buffer;
}

/** A PNG of four by four purple pixels. */
const PURPLE =
	'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFUlEQVR42mOMEun5z4AEmBjQAGEBAIFWAgEEV92hAAAAAElFTkSuQmCC';

const grey = (...shades: number[]) =>
	new Uint8ClampedArray(shades.flatMap((shade) => [shade, shade, shade, 255]));

describe('a picture made small for the model', () => {
	it('averages what each small square covers', () => {
		const small = shrink({ data: grey(0, 255, 255, 0), width: 2, height: 2 }, 1);
		expect([...small]).toEqual([0.5, 0.5, 0.5]);
	});

	it('repeats the pixels of a picture smaller than that', () => {
		const large = shrink({ data: grey(0, 255), width: 2, height: 1 }, 4);
		const row = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
		expect([...large]).toEqual([...row, ...row, ...row, ...row]);
	});
});

describe('a picture’s size, before it is unpacked', () => {
	it('is read from each kind', () => {
		expect(pictureHead(jpeg)).toEqual({ kind: 'jpeg', width: 1024, height: 1024 });
		expect(pictureHead(webp)).toEqual({ kind: 'webp', width: 1024, height: 1024 });
		expect(pictureHead(png(3, 2))).toEqual({ kind: 'png', width: 3, height: 2 });
	});
});

describe('the picture checker, in the Workers runtime', () => {
	it.for([
		['a JPEG', jpeg],
		['a WebP', webp],
		['a PNG', fromBase64(PURPLE).buffer]
	] as const)('lets %s through', async ([, picture]) => {
		const checked = await checkPicture(picture);
		expect(checked?.held).toBe(false);
		const chances = Object.values(checked?.kinds ?? {});
		expect(chances.reduce((sum, chance) => sum + chance, 0)).toBeCloseTo(1, 2);
	});

	it('says when it can’t read one', async () => {
		expect(await checkPicture(new TextEncoder().encode('a script').buffer)).toBeUndefined();
		expect(await checkPicture(jpeg.slice(0, 40))).toBeUndefined();
		expect(await checkPicture(png(3, 2))).toBeUndefined();
	});

	it('never unpacks one too large for its memory', async () => {
		expect(await checkPicture(png(30_000, 30_000))).toBeUndefined();
	});
});
