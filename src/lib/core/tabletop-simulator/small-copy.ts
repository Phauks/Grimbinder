/**
 * A smaller copy of a very large picture on Steam, which Steam itself makes: a 19 MB sheet comes
 * as 2 MB. Many mods hold hundreds of megabytes in pictures far larger than a table shows, and
 * fetching those is most of the wait (measured over 111 mods, 2027-01-02).
 *
 * Steam doesn't document these copies, so a caller always has the picture as made to fall back on.
 * Each is a JPEG, black where the picture was see-through, which is why `seemsSolid` looks first.
 */
import { NEW_HOST } from './save-json.ts';

/** The longest sides asked for. A few sizes only, since Steam takes seconds to make a new one. */
export const SMALL_SIDE = {
	/** A whole picture, no larger than a table keeps. */
	whole: 1920,
	/** A sheet of cards, about 500 for each of ten. Steam gives no answer much above this. */
	sheet: 5000
} as const;

/** The link of a copy at most `side` long; none for a picture that isn't on Steam. */
export function smallCopyLink(link: string, side: number): string | undefined {
	const url = URL.parse(link);
	if (url?.hostname !== NEW_HOST || !url.pathname.startsWith('/ugc/')) return undefined;
	url.search = new URLSearchParams({
		imw: String(side),
		imh: String(side),
		ima: 'fit',
		impolicy: 'Letterbox',
		letterbox: 'false'
	}).toString();
	return url.href;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const SEE_THROUGH_COLOURS = 6;

const startsWith = (bytes: Uint8Array, start: readonly number[]) =>
	start.every((byte, at) => bytes[at] === byte);

/**
 * Whether the picture that starts with these bytes has nothing see-through, going by its first
 * row, which shows it for 27 of the 29 such pictures among 179 on Steam. False when unsure.
 */
export async function seemsSolid(start: Uint8Array<ArrayBuffer>): Promise<boolean> {
	if (startsWith(start, JPEG)) return true;
	if (!startsWith(start, PNG) || start.length < 33) return false;
	const view = new DataView(start.buffer, start.byteOffset, start.byteLength);
	const [width, depth, colours, interlaced] = [view.getUint32(16), start[24], start[25], start[28]];
	const packed: Uint8Array<ArrayBuffer>[] = [];
	for (let at = 8; at + 8 <= start.length;) {
		const length = view.getUint32(at);
		const kind = String.fromCharCode(...start.subarray(at + 4, at + 8));
		// One colour, or some of the palette, is see-through.
		if (kind === 'tRNS') return false;
		if (kind === 'IDAT') packed.push(start.subarray(at + 8, at + 8 + length));
		at += length + 12;
	}
	if (!packed.length) return false;
	if (colours === 2 || colours === 3 || colours === 0) return true;
	if (colours !== SEE_THROUGH_COLOURS || depth !== 8 || interlaced) return false;
	const row = await unpackedStart(packed, 1 + width * 4);
	return row !== undefined && solidRow(row);
}

/** The first `length` bytes of what was packed; none when there isn't that much. */
async function unpackedStart(
	packed: Uint8Array<ArrayBuffer>[],
	length: number
): Promise<Uint8Array | undefined> {
	const out = new Uint8Array(length);
	const reader = new Blob(packed)
		.stream()
		.pipeThrough(new DecompressionStream('deflate'))
		.getReader();
	try {
		for (let at = 0; at < length;) {
			const { done, value } = await reader.read();
			if (done) return undefined;
			out.set(value.subarray(0, length - at), at);
			at += value.length;
		}
		return out;
	} catch {
		// The rest of the picture is still to come, which ends the unpacking in an error.
		return undefined;
	} finally {
		reader.cancel().catch(() => undefined);
	}
}

/** Whether a PNG's first row, with its filter in front, is solid all along. */
function solidRow(row: Uint8Array): boolean {
	// With no row above, a pixel is written as it is (0 and 2), less the one before it (1 and 4),
	// or less half the one before it (3).
	const filter = row[0]!;
	let before = 0;
	for (let at = 4; at < row.length; at += 4) {
		const left = filter === 3 ? before >> 1 : filter === 1 || filter === 4 ? before : 0;
		before = (row[at]! + left) & 255;
		if (before < 255) return false;
	}
	return true;
}
