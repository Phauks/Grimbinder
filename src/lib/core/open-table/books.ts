/**
 * The rulebooks of a game on the open table (plan M262): PDFs everyone at it can read beside it.
 * The room keeps only what each is called and its link, which a device loads once someone reads it.
 */
import { stoppedIn } from '../words/stopped-words.ts';

export interface TableBook {
	id: string;
	/** What its maker or the host calls it; none for one without a name. */
	name?: string;
	/** Where the PDF is, always https. */
	link: string;
	/** Where its maker left it open, when that isn't the first page. */
	page?: number;
}

/** The most one Workshop mod of 111 tried has is 61. */
export const MAX_BOOKS = 80;
export const MAX_BOOK_NAME = 60;
const MAX_LINK = 1000;
const MAX_PAGE = 5000;

/** An https link a browser can load a file from, or nothing. */
export function bookLink(raw: unknown): string | undefined {
	if (typeof raw !== 'string') return undefined;
	const text = raw.trim();
	if (text.length > MAX_LINK || !URL.canParse(text)) return undefined;
	const url = new URL(text);
	return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
}

/** One book as a device sent it, with this id; none when it has no link to load. */
export function readBook(raw: unknown, id: string): TableBook | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { name, link, page } = raw as Record<string, unknown>;
	const to = bookLink(link);
	if (!to) return undefined;
	const words = typeof name === 'string' ? name.slice(0, MAX_BOOK_NAME).trim() : '';
	const at = Number.isInteger(page) ? (page as number) : 1;
	return {
		id,
		...(words && !stoppedIn(words) ? { name: words } : {}),
		link: to,
		...(at > 1 && at <= MAX_PAGE ? { page: at } : {})
	};
}

/** The books in a table's file, each file once. */
export function readBooks(raw: unknown, id: () => string): TableBook[] {
	const books = (Array.isArray(raw) ? raw : []).flatMap((one) => readBook(one, id()) ?? []);
	return withoutSame(books).slice(0, MAX_BOOKS);
}

/** A book in a file, which the room it is opened in gives an id. */
export type FileBook = Omit<TableBook, 'id'>;
export const fileBooks = (raw: unknown): FileBook[] =>
	readBooks(raw, () => '').map(({ id: _id, ...book }) => {
		void _id;
		return book;
	});

/** Each link once, where it first is. */
export const withoutSame = <T extends { link: string }>(books: readonly T[]): T[] =>
	[...new Map(books.toReversed().map((book) => [book.link, book])).values()].toReversed();

/** These and one more; none when it is no book, one of them already, or one too many. */
export function withBook(
	books: readonly TableBook[],
	book: TableBook | undefined
): TableBook[] | undefined {
	const has = !book || books.length >= MAX_BOOKS || books.some(({ link }) => link === book.link);
	return has ? undefined : [...books, book];
}

/** These without that one; none when it isn't among them. */
export function withoutBook(books: readonly TableBook[], id: unknown): TableBook[] | undefined {
	const left = books.filter((book) => book.id !== id);
	return left.length === books.length ? undefined : left;
}
