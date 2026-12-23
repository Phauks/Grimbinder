import { expect, test } from 'vitest';
import { screenshotPart } from './screenshot.ts';

/** The colour of a pixel of the picture, given as shares of its width and height. */
async function pixel(picture: ImageBitmap, x: number, y: number): Promise<number[]> {
	const canvas = new OffscreenCanvas(picture.width, picture.height);
	const context = canvas.getContext('2d')!;
	context.drawImage(picture, 0, 0);
	const at = [Math.floor(picture.width * x), Math.floor(picture.height * y)] as const;
	return [...context.getImageData(...at, 1, 1).data.slice(0, 3)];
}

test('a picture of a part leaves out what is above it and beside it', async () => {
	// The board (blue) under the toolbar and left of a call's faces (both red).
	const page = document.createElement('div');
	page.style.cssText = 'width:300px;height:200px;background:rgb(255,0,0);padding-top:50px';
	const board = document.createElement('div');
	board.style.cssText = 'width:200px;height:100px;background:rgb(0,0,255)';
	page.append(board);
	document.body.append(page);

	const picture = await createImageBitmap(await screenshotPart(page, board));
	page.remove();

	expect(picture.width / picture.height).toBeCloseTo(2, 1);
	for (const [x, y] of [
		[0.02, 0.02],
		[0.98, 0.02],
		[0.98, 0.98]
	])
		expect(await pixel(picture, x, y)).toEqual([0, 0, 255]);
});
