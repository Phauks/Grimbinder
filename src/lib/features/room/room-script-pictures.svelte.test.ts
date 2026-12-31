import { describe, expect, it } from 'vitest';
import { dataPictureSize, isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import type { Script } from '#lib/core/data/index.ts';
import { needsRedrawing, redrawn } from './room-script-pictures.ts';

const svg = (size: string) =>
	`data:image/svg+xml;base64,${btoa(
		`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 400 400"><circle cx="200" cy="200" r="150" fill="#0070b0"/></svg>`
	)}`;
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const LINK = 'https://images.example.test/lamp.svg';

const script = (image: string | string[]) =>
	({
		meta: { name: 'Dusk' },
		entries: [
			{ kind: 'official', id: 'cardcounter' },
			{ kind: 'custom', character: { id: 'lamp', name: 'Lamp', image } }
		]
	}) as unknown as Script;
const imageOf = ({ entries }: Script) =>
	entries.flatMap((e) => (e.kind === 'custom' ? [e.character.image ?? []].flat() : []));

describe("a script's pictures for the room's other devices", () => {
	it('are drawn as plain pictures when they are SVGs, each at its place', async () => {
		const sent = script([svg('width="400" height="400"'), PNG, svg('')]);
		expect(needsRedrawing(sent)).toBe(true);
		const ready = await redrawn(sent);
		const [sized, kept, sizeless] = imageOf(ready);
		expect(dataPictureSize(sized)).toEqual({ width: 192, height: 192 });
		expect(isSafeDataPicture(sizeless)).toBe(true);
		expect(kept).toBe(PNG);
		expect(needsRedrawing(ready)).toBe(false);
	});

	it('stay as they are when other devices show them already, or load them from a site', () => {
		expect(needsRedrawing(script([PNG, LINK]))).toBe(false);
	});

	it("stay as they are when they can't be drawn", async () => {
		const broken = script('data:image/svg+xml;base64,AAAA');
		expect(await redrawn(broken)).toEqual(broken);
	});
});
