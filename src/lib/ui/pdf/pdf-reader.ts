/**
 * The reader itself, run in a sealed frame (pdf-box.ts): pdf.js (Apache-2.0) opens the file, and
 * only pictures of its pages and their words go out to the page. Nothing in a PDF runs: pdf.js's
 * part for a PDF's own scripts (pdf.sandbox) isn't in the app, and links and forms do nothing.
 */
import {
	getDocument,
	PDFWorker,
	Util,
	type PDFDocumentProxy,
	type RenderTask
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { DataKind, FromReader, PageWords, ToReader } from './messages.ts';

declare global {
	interface Window {
		/** From static/pdf-sandbox.js. */
		readerParts: { port: MessagePort; worker: string };
	}
}

const { port, worker } = window.readerParts;
const say = (message: FromReader, moved: Transferable[] = []) => port.postMessage(message, moved);

// A hidden frame is never drawn, so its own never comes.
window.requestAnimationFrame = (next) => window.setTimeout(() => next(performance.now()), 0);

/** Files of ours it asked the page for, as the frame can load none. */
const asked = new Map<number, (bytes: ArrayBuffer | undefined) => void>();
let count = 0;

class FromPage {
	async fetch({ kind, filename }: { kind: DataKind; filename: string }): Promise<Uint8Array> {
		const id = ++count;
		const bytes = await new Promise<ArrayBuffer | undefined>((resolve) => {
			asked.set(id, resolve);
			say({ type: 'needs', id, kind, name: filename });
		});
		if (!bytes) throw new Error(`No ${filename}`);
		return new Uint8Array(bytes);
	}
}

let pdf: PDFDocumentProxy | undefined;
const drawing = new Map<number, RenderTask>();
const stopped = new Set<number>();

async function open(file: ArrayBuffer) {
	const code = URL.createObjectURL(new Blob([worker], { type: 'text/javascript' }));
	try {
		pdf = await getDocument({
			data: new Uint8Array(file),
			worker: PDFWorker.create({ port: new Worker(code) }),
			BinaryDataFactory: FromPage,
			useWorkerFetch: false,
			cMapPacked: true,
			// Only a mark that there are some: each is asked of the page by its name.
			cMapUrl: '/',
			standardFontDataUrl: '/',
			wasmUrl: '/',
			enableXfa: false,
			stopAtErrors: false
		}).promise;
		const pages = await Promise.all(
			Array.from({ length: pdf.numPages }, async (_, at) => {
				const { width, height } = (await pdf!.getPage(at + 1)).getViewport({ scale: 1 });
				return { width, height };
			})
		);
		say({ type: 'opened', pages });
	} catch (error) {
		const locked = error instanceof Error && error.name === 'PasswordException';
		say({ type: 'failed', why: locked ? 'locked' : 'broken' });
	}
}

async function draw({ id, page: at, width }: Extract<ToReader, { type: 'draw' }>) {
	try {
		const page = await pdf!.getPage(at);
		const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
		if (stopped.delete(id)) return say({ type: 'drawn', id });
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(viewport.width);
		canvas.height = Math.round(viewport.height);
		const task = page.render({ canvas, viewport });
		drawing.set(id, task);
		await task.promise;
		const picture = await createImageBitmap(canvas);
		// Gives its memory back at once on iOS, which otherwise keeps it until much later.
		canvas.width = canvas.height = 0;
		say({ type: 'drawn', id, picture }, [picture]);
	} catch {
		say({ type: 'drawn', id });
	} finally {
		drawing.delete(id);
		stopped.delete(id);
	}
}

async function words(at: number) {
	const found: PageWords[] = [];
	try {
		const page = await pdf!.getPage(at);
		const view = page.getViewport({ scale: 1 });
		const { items, styles } = await page.getTextContent();
		const per = 1 / view.width;
		for (const item of items) {
			if (!('str' in item)) continue;
			const [a, b, c, d, x, y] = Util.transform(view.transform, item.transform) as number[];
			const height = Math.hypot(c, d);
			const turn = Math.round((Math.atan2(b, a) * 180) / Math.PI);
			const up = height * (styles[item.fontName]?.ascent || 0.8);
			const last = found.at(-1);
			if (!item.str.trim()) {
				if (last && item.hasEOL) last.ends = true;
				else if (last && !last.text.endsWith(' ')) last.text += ' ';
				continue;
			}
			found.push({
				text: item.str,
				x: (x + up * (b / (Math.hypot(a, b) || 1))) * per,
				y: (y - up * (a / (Math.hypot(a, b) || 1))) * per,
				width: item.width * per,
				height: height * per,
				...(turn ? { turn } : {}),
				...(item.hasEOL ? { ends: true as const } : {})
			});
		}
	} catch {
		// A page that can't be read has no words to find.
	}
	say({ type: 'words', page: at, words: found });
}

port.onmessage = ({ data }: MessageEvent<ToReader>) => {
	switch (data.type) {
		case 'open':
			return void open(data.file);
		case 'draw':
			return void draw(data);
		case 'stop':
			stopped.add(data.id);
			return drawing.get(data.id)?.cancel();
		case 'words':
			return void words(data.page);
		case 'data':
			asked.get(data.id)?.(data.bytes);
			asked.delete(data.id);
	}
};
