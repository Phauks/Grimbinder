/**
 * Reading a request's body on the Worker without holding more of it than a route allows
 * (Workshop security review W9, 2026-12-18): `request.text()` reads all of it first, so a
 * caller could make the Worker hold a body of any size just to refuse it.
 */

/**
 * The body's bytes, or undefined once it is longer than `maxBytes`: refused by its
 * `Content-Length` before reading, else as soon as more than that has arrived.
 */
export async function readCappedBytes(
	request: Request,
	maxBytes: number
): Promise<Uint8Array<ArrayBuffer> | undefined> {
	const declared = Number(request.headers.get('Content-Length') ?? 0);
	if (declared > maxBytes) return undefined;
	if (!request.body) return new Uint8Array(0);
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel();
			return undefined;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let at = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, at);
		at += chunk.byteLength;
	}
	return bytes;
}

/** The body as text, or undefined once it is longer than `maxBytes`, as `readCappedBytes`. */
export async function readCappedText(
	request: Request,
	maxBytes: number
): Promise<string | undefined> {
	const bytes = await readCappedBytes(request, maxBytes);
	return bytes && new TextDecoder().decode(bytes);
}

/** The body as JSON, or undefined when it is longer than `maxBytes` or isn't JSON. */
export async function readCappedJson(request: Request, maxBytes: number): Promise<unknown> {
	const text = await readCappedText(request, maxBytes);
	try {
		return text === undefined ? undefined : JSON.parse(text);
	} catch {
		return undefined;
	}
}
