import { expect, it } from 'vitest';
import { describeMedia, parseMedia } from './media-item.ts';

// Trevor, 2026-12-22: account sync covers "Everything incl. images now".

it('keeps short text in the document and anything longer, or a picture, as a file', async () => {
	const choice = new Blob(['{"kind":"none"}'], { type: 'application/json' });
	expect(await describeMedia('background:game:g1', choice)).toEqual({
		ref: 'background:game:g1',
		type: 'application/json',
		text: '{"kind":"none"}'
	});

	const pack = await describeMedia('art:a', new Blob(['x'.repeat(5000)], { type: 'text/plain' }));
	expect(pack).toMatchObject({ size: 5000, file: expect.stringMatching(/^[0-9a-f]{64}$/) });
	const picture = await describeMedia(
		'background:default',
		new Blob(['x'], { type: 'image/jpeg' })
	);
	expect(picture.text).toBeUndefined();
});

it('reads a document back as it was described, whatever order its fields come in', async () => {
	const item = await describeMedia('art:a', new Blob(['x'.repeat(5000)], { type: 'text/plain' }));
	const stored = Object.fromEntries(Object.entries(item).reverse());
	expect(JSON.stringify(parseMedia(stored))).toBe(JSON.stringify(item));
	expect(parseMedia({ ...item, file: '../other' })).toBeNull();
	expect(parseMedia({ ref: 'art:a' })).toBeNull();
	expect(parseMedia(undefined)).toBeNull();
});
