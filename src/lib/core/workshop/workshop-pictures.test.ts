import { describe, expect, it } from 'vitest';
import {
	MAX_PICTURE_BYTES,
	MAX_PICTURES,
	parsePicturePath,
	pictureBytes,
	picturePath,
	readPictures
} from './workshop-pictures.ts';

const url = (type: string, bytes: string) => `data:${type};base64,${btoa(bytes)}`;
const PNG = url('image/png', '\x89PNG\r\n\x1a\nrest');
const HASH = 'a1'.repeat(32);

describe('readPictures', () => {
	it('takes new pictures and ones the item has, with or without a logo', () => {
		expect(readPictures({ logo: PNG, pictures: [HASH] })).toEqual({ logo: PNG, pictures: [HASH] });
		expect(readPictures({ pictures: [] })).toEqual({ pictures: [] });
	});

	it('refuses links, other types, one too large and too many', () => {
		for (const wrong of [
			'https://example.org/logo.png',
			url('image/svg+xml', '<svg/>'),
			url('text/html', '<p>'),
			url('image/png', 'x'.repeat(MAX_PICTURE_BYTES + 100))
		]) {
			expect(readPictures({ pictures: [wrong] }), wrong.slice(0, 30)).toBeUndefined();
			expect(readPictures({ logo: wrong, pictures: [] })).toBeUndefined();
		}
		expect(readPictures({ pictures: Array(MAX_PICTURES + 1).fill(HASH) })).toBeUndefined();
		expect(readPictures({ logo: PNG })).toBeUndefined();
		expect(readPictures([PNG])).toBeUndefined();
	});
});

describe('pictureBytes', () => {
	it('reads each type by its first bytes, never by its name alone', () => {
		expect(pictureBytes(PNG)).toMatchObject({ type: 'image/png' });
		expect(pictureBytes(url('image/jpeg', '\xff\xd8\xff\xe0'))?.bytes).toHaveLength(4);
		expect(pictureBytes(url('image/webp', 'RIFF0000WEBPVP8 '))?.type).toBe('image/webp');
		expect(pictureBytes(url('image/png', '<html>'))).toBeUndefined();
		expect(pictureBytes(url('image/webp', 'RIFF0000WAVE'))).toBeUndefined();
		expect(pictureBytes('data:image/png;base64,A')).toBeUndefined();
	});
});

it('a picture path names its item and hash', () => {
	expect(parsePicturePath(picturePath('abcdefgh23', HASH))).toEqual({
		id: 'abcdefgh23',
		hash: HASH
	});
	expect(parsePicturePath(`/api/workshop/items/abcdefgh23/picture/${HASH}0`)).toBeUndefined();
});
