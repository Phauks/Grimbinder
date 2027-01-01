/**
 * What a photo says beside its picture (where and when it was taken, on which camera) comes off
 * before the server keeps one others will see. The app redraws a picture on the device, which
 * drops all of it, so its pictures stay as they are; one an API key sends comes as it was made.
 * Only the parts that draw the picture are kept, and which way up it goes.
 */
import type { RoomImageType as PictureType } from '#lib/core/sync/room-images.ts';

type Bytes = Uint8Array<ArrayBuffer>;

const PNG_KEPT = new Set(
	'IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP cICP mDCV cLLI sBIT bKGD hIST sPLT pHYs acTL fcTL fdAT'.split(
		' '
	)
);
const WEBP_KEPT = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
/** In a WebP's VP8X part: it has EXIF, and XMP. */
const WEBP_DETAILS = 0x08 | 0x04;
/** A JPEG's EXIF tag for which way up it goes, and the ways there are. */
const ORIENTATION = 0x0112;
const WAYS_UP = 8;

const textAt = (bytes: Uint8Array, at: number, length: number): string =>
	String.fromCharCode(...bytes.subarray(at, at + length));

const viewOf = (bytes: Uint8Array) =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function joined(parts: readonly Uint8Array[]): Bytes {
	const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		all.set(part, at);
		at += part.length;
	}
	return all;
}

function png(bytes: Bytes): Bytes | undefined {
	const view = viewOf(bytes);
	const kept = [bytes.subarray(0, 8)];
	for (let at = 8; at + 12 <= bytes.length;) {
		const end = at + 12 + view.getUint32(at);
		if (end > bytes.length) return undefined;
		const name = textAt(bytes, at + 4, 4);
		if (PNG_KEPT.has(name)) kept.push(bytes.subarray(at, end));
		// Anything after the end isn't the picture's.
		if (name === 'IEND') return joined(kept);
		at = end;
	}
	return undefined;
}

function webp(bytes: Bytes): Bytes | undefined {
	const view = viewOf(bytes);
	const last = 8 + view.getUint32(4, true);
	if (last > bytes.length) return undefined;
	const kept = [bytes.subarray(0, 12)];
	for (let at = 12; at + 8 <= last;) {
		const size = view.getUint32(at + 4, true);
		// Parts start on even places; the last one's filler may be missing.
		const end = at + 8 + size + (size % 2);
		if (at + 8 + size > last) return undefined;
		if (WEBP_KEPT.has(textAt(bytes, at, 4))) kept.push(bytes.subarray(at, end));
		at = end;
	}
	if (kept.length === 1) return undefined;
	const all = joined(kept);
	viewOf(all).setUint32(4, all.length - 8, true);
	if (textAt(all, 12, 4) === 'VP8X') all[20] &= ~WEBP_DETAILS;
	return all;
}

/** Which way up an EXIF part says the picture goes; undefined when it doesn't, or as it is. */
function wayUp(part: Uint8Array): number | undefined {
	// Its marker and length, `Exif` and two zeros, then a TIFF file.
	const tiff = part.subarray(10);
	if (tiff.length < 10) return undefined;
	const view = viewOf(tiff);
	const little = textAt(tiff, 0, 2) === 'II';
	const first = view.getUint32(4, little);
	if (first + 2 > tiff.length) return undefined;
	const count = view.getUint16(first, little);
	for (let i = 0; i < count; i++) {
		const at = first + 2 + i * 12;
		if (at + 12 > tiff.length) return undefined;
		if (view.getUint16(at, little) !== ORIENTATION) continue;
		const way = view.getUint16(at + 8, little);
		return way > 1 && way <= WAYS_UP ? way : undefined;
	}
	return undefined;
}

/** An EXIF part that says only which way up the picture goes. */
const onlyWayUp = (way: number): Uint8Array =>
	Uint8Array.of(
		...[0xff, 0xe1, 0, 34],
		...[0x45, 0x78, 0x69, 0x66, 0, 0],
		...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8],
		...[0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0],
		...[0, 0, 0, 0]
	);

/** Whether a JPEG's part draws the picture: not a maker's own, nor a comment. */
function drawsJpeg(marker: number, part: Uint8Array): boolean {
	if (marker === 0xfe) return false;
	if (marker < 0xe0 || marker > 0xef) return true;
	// Its colours: how they are kept, and which ones they are.
	return (
		textAt(part, 4, 5) === 'JFIF\0' ||
		textAt(part, 4, 12) === 'ICC_PROFILE\0' ||
		textAt(part, 4, 5) === 'Adobe'
	);
}

/** Where the picture's own data, from `at`, gives way to the next part. */
function nextMarker(bytes: Uint8Array, at: number): number {
	for (let i = at; i + 1 < bytes.length; i++) {
		const next = bytes[i + 1];
		if (bytes[i] === 0xff && next !== 0 && next !== 0xff && (next < 0xd0 || next > 0xd7)) return i;
	}
	return bytes.length;
}

function jpeg(bytes: Bytes): Bytes | undefined {
	const view = viewOf(bytes);
	const kept: Uint8Array[] = [bytes.subarray(0, 2)];
	let way: number | undefined;
	let drawn = false;
	for (let at = 2; at + 2 <= bytes.length;) {
		if (bytes[at] !== 0xff) return undefined;
		const marker = bytes[at + 1];
		// Filler before a part.
		if (marker === 0xff) {
			at++;
			continue;
		}
		// The end: a phone may put a film or a second picture after it.
		if (marker === 0xd9) {
			kept.push(bytes.subarray(at, at + 2));
			break;
		}
		if (at + 4 > bytes.length) return undefined;
		let end = at + 2 + view.getUint16(at + 2);
		if (end > bytes.length || end < at + 4) return undefined;
		const part = bytes.subarray(at, end);
		if (marker === 0xe1 && textAt(part, 4, 6) === 'Exif\0\0') way ??= wayUp(part);
		if (drawsJpeg(marker, part)) {
			if (marker === 0xda) {
				end = nextMarker(bytes, end);
				drawn = true;
			}
			kept.push(bytes.subarray(at, end));
		}
		at = end;
	}
	if (!drawn) return undefined;
	if (way !== undefined) kept.splice(1, 0, onlyWayUp(way));
	return joined(kept);
}

/**
 * The picture without its photo's details; the same bytes when it has none. Undefined when it
 * can't be read to its end, so nothing unread is ever kept.
 */
export function withoutPhotoDetails(type: PictureType, bytes: Bytes): Bytes | undefined {
	const read = { 'image/png': png, 'image/jpeg': jpeg, 'image/webp': webp }[type](bytes);
	return read?.length === bytes.length && read.every((byte, i) => byte === bytes[i]) ? bytes : read;
}
