/** The PDFs lying on a Tabletop Simulator table, as the rulebooks of an open table (plan M262). */
import { MAX_BOOK_NAME, MAX_BOOKS, withoutSame, type TableBook } from '../open-table/books.ts';
import { fileLink, isObject, objects, text, type Json } from './save-json.ts';

/** As deep as its bags are looked into. */
const DEPTH = 4;

function booksIn(pieces: readonly Json[], depth: number): Omit<TableBook, 'id'>[] {
	return pieces.flatMap((piece) => {
		const pdf = isObject(piece.CustomPDF) ? piece.CustomPDF : {};
		const link = piece.Name === 'Custom_PDF' ? fileLink(pdf.PDFUrl) : undefined;
		const name = text(piece.Nickname).replace(/\s+/g, ' ').slice(0, MAX_BOOK_NAME).trim();
		// Counted from 0.
		const at = typeof pdf.PDFPage === 'number' ? Math.floor(pdf.PDFPage) + 1 : 1;
		const own = link ? [{ ...(name ? { name } : {}), link, ...(at > 1 ? { page: at } : {}) }] : [];
		const more = depth ? booksIn(objects(piece.ContainedObjects), depth - 1) : [];
		return [...own, ...more];
	});
}

/** Each of them once, in the order its maker put them out. */
export const rulebooksIn = (json: Json): Omit<TableBook, 'id'>[] =>
	withoutSame(booksIn(objects(json.ObjectStates), DEPTH)).slice(0, MAX_BOOKS);
