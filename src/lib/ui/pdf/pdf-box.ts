/**
 * A PDF opened in a sealed frame (ui/sealed-frame.ts), as anyone can write one: a hole in the
 * reader would reach nothing of the app's, nor the network. What comes out of it is pictures of
 * its pages and plain words. Downloaded with the first PDF someone opens.
 */
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { openSealedFrame } from '#lib/ui/sealed-frame.ts';
import { dataFile } from './data-files.ts';
import type { FromReader, PageSize, PageWords, ToReader } from './messages.ts';
import readerUrl from './pdf-reader.ts?worker&url';
// `legacy` also runs in browsers a few years old; the other build needs this year's.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url';

export class PdfError extends Error {
	readonly why: 'locked' | 'broken';
	constructor(why: 'locked' | 'broken') {
		super(`The PDF is ${why}`);
		this.why = why;
	}
}

export interface PdfBox {
	readonly pages: readonly PageSize[];
	/** The page `width` pixels wide; none when `signal` stopped it or it can't be drawn. */
	draw(page: number, width: number, signal?: AbortSignal): Promise<ImageBitmap | undefined>;
	words(page: number): Promise<readonly PageWords[]>;
	close(): void;
}

async function workerCode(): Promise<string> {
	const answer = await fetchWithTimeout(workerUrl, { timeoutMs: SLOW_FETCH_TIMEOUT_MS });
	if (!answer.ok) throw new Error(`The PDF reader didn't load (${answer.status})`);
	return answer.text();
}

/** Opens the file, which is handed over, so the caller's own copy is gone. */
export async function openPdf(file: ArrayBuffer): Promise<PdfBox> {
	const worker = await workerCode();
	const reader = new URL(readerUrl, location.href).href;
	const { port, close } = await openSealedFrame({
		title: 'PDF',
		start: '/pdf-sandbox.js',
		policy: ` ${reader} 'wasm-unsafe-eval'; worker-src blob:; img-src blob: data:; style-src 'unsafe-inline'`,
		engine: { reader, worker }
	});
	const say = (message: ToReader, moved: Transferable[] = []) => port.postMessage(message, moved);
	const drawn = new Map<number, (picture: ImageBitmap | undefined) => void>();
	const read = new Map<number, (words: PageWords[]) => void>();
	const kept = new Map<number, Promise<readonly PageWords[]>>();
	let pictures = 0;
	const pages = await new Promise<PageSize[]>((resolve, reject) => {
		port.onmessage = ({ data }: MessageEvent<FromReader>) => {
			switch (data.type) {
				case 'opened':
					return resolve(data.pages);
				case 'failed':
					return reject(new PdfError(data.why));
				case 'drawn':
					drawn.get(data.id)?.(data.picture);
					return void drawn.delete(data.id);
				case 'words':
					read.get(data.page)?.(data.words);
					return void read.delete(data.page);
				case 'needs': {
					const { id } = data;
					void dataFile(data.kind, data.name).then((bytes) =>
						say({ type: 'data', id, ...(bytes ? { bytes } : {}) }, bytes ? [bytes] : [])
					);
				}
			}
		};
		say({ type: 'open', file }, [file]);
	}).catch((error) => {
		close();
		throw error;
	});
	return {
		pages,
		draw(page, width, signal) {
			if (signal?.aborted) return Promise.resolve(undefined);
			const id = ++pictures;
			const stop = () => say({ type: 'stop', id });
			signal?.addEventListener('abort', stop, { once: true });
			return new Promise<ImageBitmap | undefined>((resolve) => {
				drawn.set(id, resolve);
				say({ type: 'draw', id, page, width });
			}).finally(() => signal?.removeEventListener('abort', stop));
		},
		words(page) {
			const now = kept.get(page);
			if (now) return now;
			const next = new Promise<PageWords[]>((resolve) => {
				read.set(page, resolve);
				say({ type: 'words', page });
			});
			kept.set(page, next);
			return next;
		},
		close
	};
}
