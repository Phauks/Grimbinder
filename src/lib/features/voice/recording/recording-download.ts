/**
 * Saving a whole recording to the owner's own device as one zip: loaded only on the
 * Recordings page, so the game screens never carry the zip writer.
 */
import { downloadParts, extensionFor } from '#lib/core/record/download.ts';
import type { KeptKeys } from '#lib/core/record/kept.ts';
import { zipStored, type ZipEntry } from '#lib/core/record/zip.ts';
import { downloadBlob } from '#lib/ui/download.ts';
import { ask, listRecording } from '../recordings.ts';

/**
 * One file of a recording as bytes and its type, from the first key that may have it; 'gone'
 * when every key was told it isn't there (its speaker deleted it), none when it couldn't be had.
 */
async function recordedBytes(
	kept: KeptKeys,
	path: string
): Promise<{ data: Uint8Array<ArrayBuffer>; type: string } | 'gone' | undefined> {
	let gone = true;
	for (const key of kept.keys) {
		try {
			const response = await ask({ id: kept.id, key }, path);
			if (response.ok)
				return {
					data: new Uint8Array(await response.arrayBuffer()),
					type: response.headers.get('Content-Type') ?? ''
				};
			if (response.status !== 404) gone = false;
		} catch {
			gone = false;
		}
	}
	return gone ? 'gone' : undefined;
}

/**
 * Saves everything recorded to this device as one zip (the owner's, after Game over: Trevor,
 * 2026-12-22, "download files to their own computer so we don't have to maintain long on
 * server"). It asks the server what there is first, so a file deleted since the page opened is
 * left out, as is one deleted while it runs. False when the recording or a file couldn't be
 * had: nothing is saved half.
 */
export async function downloadRecording(
	kept: KeptKeys,
	fileName: string,
	onProgress?: (done: number, of: number) => void
): Promise<boolean> {
	const listing = await listRecording(kept);
	if (typeof listing !== 'object' || !listing.all) return false;
	const parts = downloadParts(listing);
	const modified = new Date(listing.startedAt);
	const entries: ZipEntry[] = [];
	for (const [index, part] of parts.entries()) {
		const file = await recordedBytes(kept, part.path);
		if (!file) return false;
		if (file !== 'gone')
			entries.push({ name: `${part.name}.${extensionFor(file.type)}`, data: file.data, modified });
		onProgress?.(index + 1, parts.length);
	}
	downloadBlob(fileName, new Blob(zipStored(entries), { type: 'application/zip' }));
	return true;
}
