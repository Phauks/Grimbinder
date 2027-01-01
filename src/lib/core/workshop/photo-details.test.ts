import { describe, expect, it } from 'vitest';
import { withoutPhotoDetails } from './photo-details.ts';

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const latin = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const textOf = (bytes: Uint8Array) => String.fromCharCode(...bytes);
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

// 3 by 2 pixels in each format, as an image library writes them.
const PNG = bytesOf(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC'
);
const JPEG = bytesOf(
	'/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDgqKKK8M/VD//Z'
);
const WEBP = bytesOf(
	'UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAAgAAAQAAQUxQSAcAAAAAZGRkZGRkAFZQOCAwAAAA0AEAnQEqAwACAAFAJiWgAnS6AfgAA7AA/vYTX/4s5GI7PN/+BO/AnfgTv/AAAAAA'
);

const PLACE = 'GPS 18.46 N 66.10 W';

/** A JPEG part: its marker, its length and what it holds. */
const jpegPart = (marker: number, holds: Uint8Array) =>
	join(Uint8Array.of(0xff, marker, 0, holds.length + 2), holds);
/** EXIF as a phone writes it: which way up, then the place. */
const exif = (way: number) =>
	join(
		latin('Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0'),
		Uint8Array.of(way, 0, 0, 0, 0, 0, 0, 0),
		latin(PLACE)
	);
const photo = (way: number) =>
	join(
		JPEG.slice(0, 2),
		jpegPart(0xe1, exif(way)),
		jpegPart(0xed, latin(PLACE)),
		jpegPart(0xfe, latin(PLACE)),
		JPEG.slice(2),
		// A phone's moving photo puts its film after the picture.
		latin(PLACE)
	);
/** A PNG or WebP part, by its name; nobody reads the PNG's check sum here. */
const pngPart = (name: string, holds: string) =>
	join(Uint8Array.of(0, 0, 0, holds.length), latin(name + holds), new Uint8Array(4));
const webpPart = (name: string, holds: string) =>
	join(latin(name), Uint8Array.of(holds.length, 0, 0, 0), latin(holds));

describe('withoutPhotoDetails', () => {
	it('leaves a picture with none as it is, so its name by its bytes stays', () => {
		expect(withoutPhotoDetails('image/png', PNG)).toBe(PNG);
		expect(withoutPhotoDetails('image/jpeg', JPEG)).toBe(JPEG);
		expect(withoutPhotoDetails('image/webp', WEBP)).toBe(WEBP);
	});

	it('takes the place out of a JPEG, and what follows the picture', () => {
		expect(textOf(photo(1))).toContain(PLACE);
		expect(withoutPhotoDetails('image/jpeg', photo(1))).toEqual(JPEG);
	});

	it('keeps which way up a JPEG goes, and nothing else of its EXIF', () => {
		const turned = withoutPhotoDetails('image/jpeg', photo(6))!;
		expect(textOf(turned)).not.toContain('GPS');
		expect(turned).toHaveLength(JPEG.length + 36);
		// Read again, it is as it should be.
		expect(withoutPhotoDetails('image/jpeg', turned)).toBe(turned);
	});

	it('takes the words and EXIF out of a PNG', () => {
		const said = join(
			PNG.slice(0, 33),
			pngPart('tEXt', PLACE),
			pngPart('eXIf', PLACE),
			PNG.slice(33),
			latin(PLACE)
		);
		expect(withoutPhotoDetails('image/png', said)).toEqual(PNG);
	});

	it('takes EXIF and XMP out of a WebP, which then says it has neither', () => {
		const said = join(WEBP, webpPart('EXIF', `${PLACE}!`), webpPart('XMP ', `${PLACE}!`));
		new DataView(said.buffer).setUint32(4, said.length - 8, true);
		said[20] |= 0x0c;
		expect(withoutPhotoDetails('image/webp', said)).toEqual(WEBP);
	});

	it('refuses one it cannot read to the end', () => {
		expect(withoutPhotoDetails('image/png', PNG.slice(0, 50))).toBeUndefined();
		expect(withoutPhotoDetails('image/jpeg', JPEG.slice(0, 100))).toBeUndefined();
		expect(withoutPhotoDetails('image/webp', WEBP.slice(0, 40))).toBeUndefined();
		expect(withoutPhotoDetails('image/jpeg', latin('\xff\xd8\xff'))).toBeUndefined();
	});
});
