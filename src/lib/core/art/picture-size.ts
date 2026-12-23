/**
 * A `data:` picture's size in pixels, read from its header without unpacking it (security
 * review W3, 2026-12-18): a small PNG or WebP can claim tens of thousands of pixels a side and
 * need gigabytes to draw, so an art pack's pictures are checked before they are kept or shared.
 * PNG, JPEG and WebP only; anything else, or a header that doesn't match its type, has no size.
 */

export interface PixelSize {
	width: number;
	height: number;
}

/** The most pixels an art pack picture may have on a side. */
export const MAX_PICTURE_SIDE = 1024;

/** The pictures a shared file may hold, by the type a data address names, as people know them. */
export const PICTURE_TYPES = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' } as const;

const DATA_PICTURE = new RegExp(
	`^data:image/(${Object.keys(PICTURE_TYPES).join('|')});base64,([A-Za-z0-9+/]+=*)$`
);

function bytesOf(base64: string): Uint8Array | undefined {
	try {
		const text = atob(base64);
		const bytes = new Uint8Array(text.length);
		for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
		return bytes;
	} catch {
		return undefined;
	}
}

const ascii = (b: Uint8Array, at: number, length: number) =>
	String.fromCharCode(...b.subarray(at, at + length));
const be16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const le16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const le24 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);

function pngSize(b: Uint8Array): PixelSize | undefined {
	const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
	if (b.length < 24 || signature.some((byte, i) => b[i] !== byte)) return undefined;
	if (ascii(b, 12, 4) !== 'IHDR') return undefined;
	const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
	return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Start-of-frame markers, which hold the size: C0 to CF but for C4, C8 and CC. */
const isFrame = (marker: number) =>
	marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

function jpegSize(b: Uint8Array): PixelSize | undefined {
	if (b[0] !== 0xff || b[1] !== 0xd8) return undefined;
	let at = 2;
	while (at + 9 < b.length) {
		if (b[at] !== 0xff) return undefined;
		const marker = b[at + 1];
		if (marker === 0xff) {
			at += 1;
			continue;
		}
		if (isFrame(marker)) return { width: be16(b, at + 7), height: be16(b, at + 5) };
		// Markers without a length.
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			at += 2;
			continue;
		}
		at += 2 + be16(b, at + 2);
	}
	return undefined;
}

function webpSize(b: Uint8Array): PixelSize | undefined {
	if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return undefined;
	switch (ascii(b, 12, 4)) {
		case 'VP8 ':
			return { width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
		case 'VP8L':
			if (b[20] !== 0x2f) return undefined;
			return {
				width: 1 + (((b[22] & 0x3f) << 8) | b[21]),
				height: 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6))
			};
		case 'VP8X':
			return { width: 1 + le24(b, 24), height: 1 + le24(b, 27) };
		default:
			return undefined;
	}
}

/** A PNG, JPEG or WebP `data:` picture's size; undefined for any other picture. */
export function dataPictureSize(picture: string): PixelSize | undefined {
	const match = DATA_PICTURE.exec(picture);
	const bytes = match && bytesOf(match[2]);
	if (!match || !bytes) return undefined;
	const size =
		match[1] === 'png' ? pngSize(bytes) : match[1] === 'jpeg' ? jpegSize(bytes) : webpSize(bytes);
	return size && size.width > 0 && size.height > 0 ? size : undefined;
}

/** Whether a `data:` picture is a PNG, JPEG or WebP of at most `MAX_PICTURE_SIDE` a side. */
export function isSafeDataPicture(picture: string): boolean {
	const size = dataPictureSize(picture);
	return !!size && size.width <= MAX_PICTURE_SIDE && size.height <= MAX_PICTURE_SIDE;
}
