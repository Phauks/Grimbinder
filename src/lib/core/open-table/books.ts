/**
 * The rulebooks of a game on the open table (plan M262): PDFs everyone at it can read beside it.
 * The room keeps what each is called and where it is: a link, which a device loads once someone
 * reads it, or the file itself, which the host shared from their device (Trevor, 2027-01-02, picked
 * "Those, plus files shared in a room").
 */
import { stoppedIn } from '../words/stopped-words.ts';

interface AnyBook {
	id: string;
	/** What its maker or the host calls it; none for one without a name. */
	name?: string;
	/** Where its maker left it open, when that isn't the first page. */
	page?: number;
}
/** One that is somewhere on the web, always https. */
interface LinkedBook extends AnyBook {
	link: string;
	file?: undefined;
}
/** One the room itself keeps, until the table is put away or the room closes. */
interface SharedBook extends AnyBook {
	link?: undefined;
	file: BookFile;
}
export type TableBook = LinkedBook | SharedBook;

/** A PDF in parts a room can hold, each by the SHA-256 of its bytes, in order. */
export interface BookFile {
	parts: string[];
}
/** A page the host shows everyone. */
export interface ShownPage {
	book: string;
	page: number;
}

/** The most one Workshop mod of 111 tried has is 61. */
export const MAX_BOOKS = 80;
export const MAX_BOOK_NAME = 60;
/** As large as a rulebook the Workshop keeps may be; 9 in 10 of 247 tried are smaller. */
export const MAX_BOOK_BYTES = 25_000_000;
/** All a room keeps at once. */
export const MAX_SHARED_BYTES = 75_000_000;
/** What one part holds, but for the last. */
export const BOOK_PART_BYTES = 1_000_000;
const MAX_PARTS = Math.ceil(MAX_BOOK_BYTES / BOOK_PART_BYTES);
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

function readFile(raw: unknown): BookFile | undefined {
	const parts = (raw as Partial<BookFile> | null | undefined)?.parts;
	if (!Array.isArray(parts) || !parts.length || parts.length > MAX_PARTS) return undefined;
	const named = parts.every((part) => typeof part === 'string' && /^[0-9a-f]{64}$/.test(part));
	return named ? { parts: [...parts] } : undefined;
}

/** One book as a device sent it, with this id; none when it has neither a link nor a file. */
export function readBook(raw: unknown, id: string): TableBook | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { name, link, file: sent, page } = raw as Record<string, unknown>;
	const to = bookLink(link);
	const file = to ? undefined : readFile(sent);
	if (!to && !file) return undefined;
	const words = typeof name === 'string' ? name.slice(0, MAX_BOOK_NAME).trim() : '';
	const at = Number.isInteger(page) ? (page as number) : 1;
	return {
		id,
		...(words && !stoppedIn(words) ? { name: words } : {}),
		...(at > 1 && at <= MAX_PAGE ? { page: at } : {}),
		...(file ? { file } : { link: to! })
	};
}

/** The books in a table's file, each once: those with a link, as it holds no PDF itself. */
export function readBooks(raw: unknown, id: () => string): TableBook[] {
	const books = (Array.isArray(raw) ? raw : []).flatMap((one) => {
		const book = readBook(one, id());
		return book?.link ? [book] : [];
	});
	return withoutSame(books).slice(0, MAX_BOOKS);
}

const whereIs = ({ link, file }: { link?: string; file?: BookFile }) => link ?? file?.parts.join();
/** Each link and each file once, where it first is. */
export const withoutSame = <T extends { link?: string; file?: BookFile }>(
	books: readonly T[]
): T[] =>
	[...new Map(books.toReversed().map((book) => [whereIs(book), book])).values()].toReversed();

/** The page of a book that is there, as the host's device sent it. */
export function readShownPage(raw: unknown, books: readonly TableBook[]): ShownPage | undefined {
	const { book, page } = (raw ?? {}) as Partial<Record<keyof ShownPage, unknown>>;
	const known = books.find(({ id }) => id === book);
	const real = Number.isInteger(page) && (page as number) >= 1 && (page as number) <= MAX_PAGE;
	return known && real ? { book: known.id, page: page as number } : undefined;
}
