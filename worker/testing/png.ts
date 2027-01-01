/** A PNG, 16 pixels a side, that holds `words` where its picture would be, for tests that tell pictures apart by them. */
export function pngOf(words: string): Uint8Array<ArrayBuffer> {
	const part = (name: string, holds: string) => {
		const size = new Uint8Array(4);
		new DataView(size.buffer).setUint32(0, holds.length);
		return `${String.fromCharCode(...size)}${name}${holds}\0\0\0\0`;
	};
	const head = part('IHDR', '\0\0\0\x10\0\0\0\x10\x08\x02\0\0\0');
	const all = `\x89PNG\r\n\x1a\n${head}${part('IDAT', words)}${part('IEND', '')}`;
	return Uint8Array.from(all, (letter) => letter.charCodeAt(0));
}

/** The same as a `data:` URL, as the app sends it. */
export const pngUrl = (words: string): string => {
	const text = Array.from(pngOf(words), (byte) => String.fromCharCode(byte)).join('');
	return `data:image/png;base64,${btoa(text)}`;
};
