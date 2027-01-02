/** Pages of cards or tokens to print at home and cut out (plan M258). */
import type { PdfPage } from '#lib/core/print/image-pdf.ts';
import { BLEED, inPages, PRINT_DPI, type PageGrid } from '#lib/core/print/print-game.ts';

const MM = 25.4;
const dots = (inches: number) => Math.round(inches * PRINT_DPI);
/** How long a cutting mark is, and how far from the piece it starts, in inches. */
const MARK = 0.12;

interface Sheet {
	/** In inches. */
	paper: readonly [number, number];
	/** A piece's size once cut. */
	piece: { width: number; height: number };
	grid: PageGrid;
	/** Tokens are round, with their cut drawn; cards share straight cuts, marked at the edges. */
	round?: boolean;
	/** The colour of the paper and of the cutting marks. */
	colours: { paper: string; cut: string };
}

/** The cards on a page touch, so their cuts are marked in the white round them. */
function markCuts(context: CanvasRenderingContext2D, { piece, grid }: Sheet): void {
	const across = [...new Set(grid.places.flatMap(({ x }) => [x, x + piece.width]))];
	const down = [...new Set(grid.places.flatMap(({ y }) => [y, y + piece.height]))];
	const [left, right] = [Math.min(...across), Math.max(...across)];
	const [top, bottom] = [Math.min(...down), Math.max(...down)];
	const line = (x1: number, y1: number, x2: number, y2: number) => {
		context.moveTo(dots(x1), dots(y1));
		context.lineTo(dots(x2), dots(y2));
	};
	for (const x of across) {
		line(x, top - MARK, x, top);
		line(x, bottom, x, bottom + MARK);
	}
	for (const y of down) {
		line(left - MARK, y, left, y);
		line(right, y, right + MARK, y);
	}
}

/** `pictures` (each with what is cut off round it), one for every copy, as pages of a PDF. */
export async function homeSheets(pictures: readonly Blob[], sheet: Sheet): Promise<PdfPage[]> {
	const { paper, piece, grid, round, colours } = sheet;
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = paper.map(dots);
	const context = canvas.getContext('2d');
	if (!context) throw new Error('No canvas');
	const edge = dots(BLEED);
	const [width, height] = [dots(piece.width), dots(piece.height)];
	const pages: PdfPage[] = [];
	for (const page of inPages(pictures, grid.places.length)) {
		context.fillStyle = colours.paper;
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.strokeStyle = colours.cut;
		context.lineWidth = 2;
		for (const [i, picture] of page.entries()) {
			const [x, y] = [dots(grid.places[i].x), dots(grid.places[i].y)];
			const bitmap = await createImageBitmap(picture);
			context.save();
			context.beginPath();
			if (round) context.arc(x + width / 2, y + height / 2, width / 2, 0, 2 * Math.PI);
			else context.rect(x, y, width, height);
			context.clip();
			context.drawImage(bitmap, edge, edge, width, height, x, y, width, height);
			context.restore();
			if (round) context.stroke();
			bitmap.close();
		}
		if (!round) {
			context.beginPath();
			markCuts(context, sheet);
			context.stroke();
		}
		const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
		if (!jpeg) throw new Error('The page could not be drawn');
		pages.push({
			jpeg: new Uint8Array(await jpeg.arrayBuffer()),
			paperMm: [paper[0] * MM, paper[1] * MM],
			marginMm: 0
		});
	}
	return pages;
}
