import { afterEach, describe, expect, it, vi } from 'vitest';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import type { Character } from '#lib/core/data/index.ts';
import { colouredPicture, readPixels } from './colour-pixels.ts';
import { iconsColoured } from './coloured-icon.svelte.ts';
import { iconUrl } from './icon-url.ts';

/** A black and white square, as an upload is kept. */
function picture(): string {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 8;
	const context = canvas.getContext('2d')!;
	context.fillStyle = 'black';
	context.fillRect(0, 0, 4, 8);
	context.fillStyle = 'white';
	context.fillRect(4, 0, 4, 8);
	return canvas.toDataURL('image/png');
}
/** The first pixel of a picture. */
async function corner(src: string): Promise<number[]> {
	return [...(await readPixels(src, 8))!.data.subarray(0, 4)];
}
const fox = {
	id: 'fox',
	name: 'Fox',
	type: 'townsfolk',
	image: picture(),
	imageColour: { colour: 'team' }
} as unknown as Character;

afterEach(() => vi.restoreAllMocks());

describe('a character’s icon in its colour', () => {
	it('is blue for a good player and red for an evil one', async () => {
		for (const [team, strongest] of [
			['good', 2],
			['evil', 0]
		] as const) {
			await vi.waitFor(() => expect(iconUrl(fox, team)).toMatch(/^data:image\/png/));
			const [r, g, b] = await corner(iconUrl(fox, team)!);
			expect([r, g, b].indexOf(Math.max(r, g, b))).toBe(strongest);
		}
	});
	it('is the plain picture when it can’t be read', async () => {
		vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('blocked'));
		const image = 'https://pictures.example.test/fox.png';
		await vi.waitFor(() => expect(iconUrl({ ...fox, image })).toBe(image));
	});
	it('leaves the pixels it was given alone', async () => {
		const pixels = (await readPixels(picture(), 8))!;
		const before = pixels.data.slice();
		colouredPicture(pixels, ICON_COLOURS.blue);
		expect(pixels.data).toEqual(before);
	});

	it('is there once iconsColoured has waited for it', async () => {
		const owl = { ...fox, imageColour: { colour: 'team', strength: 0.5 } } as Character;
		expect(iconUrl(owl, 'good')).toMatch(/^data:image\/gif/);
		await iconsColoured();
		expect(iconUrl(owl, 'good')).toMatch(/^data:image\/png/);
	});
});
