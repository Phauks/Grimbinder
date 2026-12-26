/** A picture or sound file as an account document (`media-sync.svelte.ts`). */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { isFileHash } from '#lib/core/protocol/account/account-files.ts';
import type { MediaItem } from '#lib/ui/media-index.ts';

/** Text up to this many bytes stays in the document, so a small choice is not a file. */
const MAX_TEXT_BYTES = 4000;

/** The document for `file` kept under `ref`. */
export async function describeMedia(ref: string, file: Blob): Promise<MediaItem> {
	const { type, size } = file;
	if (size <= MAX_TEXT_BYTES && !type.startsWith('image/')) {
		return { ref, type, text: await file.text() };
	}
	return { ref, type, file: await sha256Hex(new Uint8Array(await file.arrayBuffer())), size };
}

/**
 * A document's body, or null when it isn't one. Its fields are always in the same order, as in
 * `describeMedia`, so two copies compare as text.
 */
export function parseMedia(body: unknown): MediaItem | null {
	if (typeof body !== 'object' || body === null) return null;
	const { ref, type, text, file, size } = body as Record<string, unknown>;
	if (typeof ref !== 'string' || !ref.includes(':') || typeof type !== 'string') return null;
	if (typeof text === 'string') return { ref, type, text };
	return isFileHash(file) && typeof size === 'number' ? { ref, type, file, size } : null;
}
