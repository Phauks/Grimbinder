/**
 * Reads a PDF of a script sheet on the device (Trevor, 2026-11-05: a PDF given to Take a
 * Photo did nothing), in the app's one PDF reader (ui/pdf), so nothing leaves the device. A PDF
 * saved from a script maker carries its text, used as it is; a scanned one is read like a photo.
 */
import { pdfLines, type PdfText } from '#lib/core/photo/pdf-lines.ts';
import type { PhotoLine } from '#lib/core/photo/script-photo.ts';

/** Pages read from one file: a script is one or two sides, so more is not a script sheet. */
const MAX_PAGES = 4;
/** Pages are drawn this wide on their long side, as photos are shrunk to (photo-reader.ts). */
const LONG_SIDE = 2400;
/** Fewer letters than this on a page means it is a scan, read from its picture. */
const SCANNED = 20;

/** One page: drawn, for its QR code and a scan's text, and its own text when it has some. */
export interface PdfPage {
	canvas: HTMLCanvasElement;
	lines?: PhotoLine[];
}

/** Whether a picked file is a PDF rather than a photo. */
export function isPdf(file: Blob): boolean {
	return file.type === 'application/pdf' || (file instanceof File && /\.pdf$/i.test(file.name));
}

export async function readPdfPages(file: Blob): Promise<PdfPage[]> {
	const { openPdf } = await import('#lib/ui/pdf/pdf-box.ts');
	const pdf = await openPdf(await file.arrayBuffer());
	try {
		const pages: PdfPage[] = [];
		for (const [at, { width, height }] of pdf.pages.slice(0, MAX_PAGES).entries()) {
			const scale = LONG_SIDE / Math.max(width, height);
			const picture = await pdf.draw(at + 1, Math.round(width * scale));
			if (!picture) throw new Error(`Page ${at + 1} couldn't be drawn`);
			const canvas = document.createElement('canvas');
			canvas.width = picture.width;
			canvas.height = picture.height;
			canvas.getContext('2d')!.drawImage(picture, 0, 0);
			picture.close();
			const items = (await pdf.words(at + 1)).map((run): PdfText => ({
				text: run.text,
				x: run.x * width,
				y: height - (run.y + run.height) * width,
				width: run.width * width,
				height: run.height * width
			}));
			const letters = items.reduce((sum, item) => sum + item.text.trim().length, 0);
			pages.push({
				canvas,
				...(letters >= SCANNED && { lines: pdfLines(items, { height, scale }) })
			});
		}
		return pages;
	} finally {
		pdf.close();
	}
}
