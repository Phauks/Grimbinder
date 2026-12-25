/** A picture's kind and size, read from its first bytes, before anything unpacks it. */

export interface PictureHead {
	kind: 'jpeg' | 'png' | 'webp';
	width: number;
	height: number;
}

const startsWith = (view: DataView, at: number, text: string): boolean =>
	view.byteLength >= at + text.length &&
	[...text].every((letter, i) => view.getUint8(at + i) === letter.charCodeAt(0));

/** The size in a JPEG's frame header: the first of its parts numbered C0 to CF that is one. */
function jpegHead(view: DataView): PictureHead | undefined {
	let at = 2;
	while (at + 9 <= view.byteLength && view.getUint8(at) === 0xff) {
		const marker = view.getUint8(at + 1);
		// Padding between parts.
		if (marker === 0xff) at += 1;
		else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
			return { kind: 'jpeg', height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
		} else at += 2 + view.getUint16(at + 2);
	}
	return undefined;
}

/** The size in a WebP's first part: lossy, lossless, or one with extras such as see-through parts. */
function webpHead(view: DataView): PictureHead | undefined {
	if (view.byteLength < 30) return undefined;
	const size = (width: number, height: number) => ({ kind: 'webp', width, height }) as const;
	if (startsWith(view, 12, 'VP8 ')) {
		return size(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
	}
	if (startsWith(view, 12, 'VP8L')) {
		const bits = view.getUint32(21, true);
		return size((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
	}
	if (startsWith(view, 12, 'VP8X')) {
		const low = (at: number) => view.getUint16(at, true) + (view.getUint8(at + 2) << 16) + 1;
		return size(low(24), low(27));
	}
	return undefined;
}

/** Undefined when it is none of the three, or is cut short. */
export function pictureHead(bytes: ArrayBuffer): PictureHead | undefined {
	const view = new DataView(bytes);
	if (startsWith(view, 0, '\xff\xd8')) return jpegHead(view);
	if (startsWith(view, 0, 'RIFF') && startsWith(view, 8, 'WEBP')) return webpHead(view);
	if (startsWith(view, 0, '\x89PNG\r\n\x1a\n') && view.byteLength >= 24) {
		return { kind: 'png', width: view.getUint32(16), height: view.getUint32(20) };
	}
	return undefined;
}
