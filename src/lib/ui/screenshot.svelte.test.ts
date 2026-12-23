import { expect, test } from 'vitest';
import { screenshotParts } from './screenshot.ts';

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

	const picture = await createImageBitmap(await screenshotParts(page, [board]));
	page.remove();

	expect(picture.width / picture.height).toBeCloseTo(2, 1);
	for (const [x, y] of [
		[0.02, 0.02],
		[0.98, 0.02],
		[0.98, 0.98]
	])
		expect(await pixel(picture, x, y)).toEqual([0, 0, 255]);
});

test('parts go one under the other, without what is between them', async () => {
	// The board (blue), the reminder bank (red) and the game's info (green).
	const page = document.createElement('div');
	page.style.cssText = 'width:200px;height:150px;background:rgb(255,0,0)';
	const [board, , info] = ['0,0,255', '255,0,0', '0,255,0'].map((colour) => {
		const part = document.createElement('div');
		part.style.cssText = `height:50px;background:rgb(${colour})`;
		page.append(part);
		return part;
	});
	document.body.append(page);

	const picture = await createImageBitmap(await screenshotParts(page, [board, info]));
	page.remove();

	expect(picture.width / picture.height).toBeCloseTo(2, 1);
	expect(await pixel(picture, 0.5, 0.25)).toEqual([0, 0, 255]);
	expect(await pixel(picture, 0.5, 0.75)).toEqual([0, 255, 0]);
});
