/**
 * Reads the text of a photo on the device itself (plan M54, Trevor 2026-11-05: "build it into
 * the app for local analysis"): no photo leaves the phone. Tesseract.js (Apache-2.0) runs in a
 * Web Worker from our own `/ocr/` files (vite.config.ts `filesOnUse`), loaded the first time a
 * photo is read and kept by the service worker after that, so it works offline from then on.
 */
import type { LineBox, PhotoLine } from '#lib/core/photo/script-photo.ts';
import { readQrCodes } from '#lib/ui/share/qr-reader.ts';
import { scannedScriptHash } from './share.ts';

/** Photos are shrunk to this long side first: phone photos are far larger than reading needs. */
const LONG_SIDE = 2400;
/** Tesseract's LSTM-only engine, the one whose files we serve (its `OEM.LSTM_ONLY`). */
const LSTM_ONLY = 1;

/** The photo drawn at most `LONG_SIDE` on its long side, the right way up. */
export async function photoCanvas(photo: Blob): Promise<HTMLCanvasElement> {
	const bitmap = await createImageBitmap(photo);
	const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	return canvas;
}

/**
 * The script link in a sheet's QR code (plan M56's printed sheets), if the picture holds one,
 * with how many codes it holds. A sheet that carries one is that exact script, so nothing on it
 * needs reading.
 */
export async function readScriptLink(
	picture: HTMLCanvasElement
): Promise<{ codes: number; hash?: string }> {
	const codes = await readQrCodes(picture);
	return { codes: codes.length, hash: codes.map(scannedScriptHash).find((h) => h !== undefined) };
}

/** A line of text and where it sits in the picture read, in that picture's pixels. */
export interface PlacedLine extends PhotoLine {
	box: LineBox;
}

/** A text reader kept open, for reading many pictures (the live scan spike) without reloading. */
export interface TextReader {
	read: (picture: HTMLCanvasElement) => Promise<PlacedLine[]>;
	close: () => Promise<void>;
}

/**
 * Opens the text reader. `onProgress` hears how far loading and each read have got, 0 to 1
 * (loading the reader, then reading); `log` hears each step the reader takes.
 */
export async function openTextReader(
	onProgress?: (share: number) => void,
	log?: (text: string) => void
): Promise<TextReader> {
	let lastStatus = '';
	let lastQuarter = -1;
	const { createWorker } = await import('tesseract.js');
	const base = new URL('/ocr', location.origin).href;
	const worker = await createWorker('eng', LSTM_ONLY, {
		workerPath: `${base}/worker.min.js`,
		corePath: base,
		langPath: base,
		workerBlobURL: false,
		// The service worker keeps the files; a second copy in IndexedDB would double the space.
		cacheMethod: 'none',
		logger: (m: { status: string; progress: number }) => {
			// Each step once as it starts, then reading in quarters.
			const quarter = Math.floor(m.progress * 4);
			if (m.status !== lastStatus || (m.status === 'recognizing text' && quarter > lastQuarter)) {
				log?.(`Text reader: ${m.status} ${Math.round(m.progress * 100)}%`);
				lastStatus = m.status;
				lastQuarter = quarter;
			}
			const loading = m.status !== 'recognizing text';
			onProgress?.(loading ? m.progress * 0.3 : 0.3 + m.progress * 0.7);
		}
	});
	return {
		async read(picture) {
			const { data } = await worker.recognize(picture, {}, { blocks: true });
			log?.(`Text reader: done, ${Math.round(data.confidence)}% confident overall`);
			return (data.blocks ?? []).flatMap((block) =>
				block.paragraphs.flatMap((paragraph) =>
					paragraph.lines.map((line) => ({
						text: line.text.trim(),
						height: line.bbox.y1 - line.bbox.y0,
						confidence: line.confidence,
						box: line.bbox
					}))
				)
			);
		},
		close: () => worker.terminate().then(() => undefined)
	};
}

/**
 * The photo's lines of text, top to bottom, with each line's height. `onProgress` hears how
 * far it has got, 0 to 1 (loading the reader, then reading); `log` hears each step the
 * reader takes, for the import log.
 */
export async function readPhotoLines(
	photo: HTMLCanvasElement,
	onProgress?: (share: number) => void,
	log?: (text: string) => void
): Promise<PlacedLine[]> {
	const reader = await openTextReader(onProgress, log);
	try {
		return await reader.read(photo);
	} finally {
		await reader.close();
	}
}
