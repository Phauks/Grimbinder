/**
 * The rulebook someone has open beside a game (plan M262), and where they are in it. It is kept
 * while its tab is behind another, and nothing of it is downloaded before it is first looked at.
 */
import type { TableBook } from '#lib/core/open-table/books.ts';
import { pageText, type PageText } from '#lib/core/rulebooks/page-text.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import type { PdfBox } from '#lib/ui/pdf/pdf-box.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { fetchBook } from './share-book.ts';

/** A big scan on a slow connection. */
const LOAD_MS = 5 * 60_000;
/** More than this many bytes is asked about first: a phone may not have the memory. */
const MANY = 50_000_000;
const WIDE_KEY = 'grim-games:rulebook-wide';

/** What stands between someone and a book's pages. */
export type BookStop =
	/** It is `megabytes` big, and waits for a yes. */
	| { why: 'big'; megabytes: number }
	/** `blocked`: its site lets no other site load it. */
	| { why: 'offline' | 'blocked' | 'locked' | 'broken' };

export class OpenBook {
	readonly book: TableBook;
	pdf = $state.raw<PdfBox>();
	stop = $state.raw<BookStop>();
	/** How much of it has come, from 0 to 1. */
	share = $state(0);
	/** The page someone reads, and where its top edge is in view: a part of its height. */
	page = $state(1);
	place = $state.raw<{ page: number; part: number }>({ page: 1, part: 0 });
	zoom = $state(1);
	/** The words of each page that has been read, in order. */
	texts = $state.raw<readonly PageText[]>([]);
	#reading = false;
	#ends = new AbortController();
	readonly #code: string | undefined;
	/** The page it opens at. */
	#first: number;

	/** `code` is the room's, which keeps the files its host shared. */
	constructor(book: TableBook, code: string | undefined, page = book.page ?? 1) {
		this.book = book;
		this.#code = code;
		this.#first = page;
		void this.load();
	}

	async load(sure = false): Promise<void> {
		this.#ends.abort();
		const { signal } = (this.#ends = new AbortController());
		this.stop = undefined;
		this.share = 0;
		try {
			const file = await this.#download(sure, signal);
			if (!file) return;
			const { openPdf, PdfError } = await import('#lib/ui/pdf/pdf-box.ts');
			const pdf = await openPdf(file).catch((error: unknown) => {
				if (error instanceof PdfError) return error.why;
				throw error;
			});
			if (signal.aborted) return void (typeof pdf === 'object' && pdf.close());
			if (typeof pdf === 'string') this.stop = { why: pdf };
			else {
				this.pdf = pdf;
				this.go(this.#first);
			}
		} catch {
			if (!signal.aborted) this.stop = { why: 'offline' };
		}
	}

	async #download(sure: boolean, signal: AbortSignal): Promise<ArrayBuffer | undefined> {
		const { link, file } = this.book;
		if (file) return fetchBook(file, this.#code ?? '', (share) => (this.share = share), signal);
		const answer = await fetchWithTimeout(link, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			timeoutMs: LOAD_MS,
			signal
		}).catch((error: unknown) => {
			if (error instanceof TypeError && navigator.onLine) return undefined;
			throw error;
		});
		if (!answer?.ok || !answer.body) {
			this.stop = { why: 'blocked' };
			return undefined;
		}
		const size = Number(answer.headers.get('Content-Length')) || 0;
		if (size > MANY && !sure) {
			void answer.body.cancel();
			this.stop = { why: 'big', megabytes: Math.round(size / 1_000_000) };
			return undefined;
		}
		const parts: BlobPart[] = [];
		let come = 0;
		for (const reader = answer.body.getReader(); ;) {
			const { done, value } = await reader.read();
			if (done) return new Blob(parts).arrayBuffer();
			parts.push(value);
			come += value.length;
			if (size) this.share = Math.min(1, come / size);
		}
	}

	/** Turns to a page, or to a place some part of the way down it. */
	go(page: number, part = 0): void {
		// Not here yet, so it opens there.
		if (!this.pdf) return void (this.#first = page);
		this.page = Math.min(Math.max(page, 1), this.pdf.pages.length);
		this.place = { page: this.page, part };
	}

	/** Reads the words of every page, for a search, once. */
	async readWords(): Promise<void> {
		const { pdf } = this;
		if (!pdf || this.#reading) return;
		this.#reading = true;
		for (let page = this.texts.length + 1; page <= pdf.pages.length; page++) {
			const text = pageText(await pdf.words(page));
			this.texts = [...this.texts, text];
		}
	}

	close(): void {
		this.#ends.abort();
		this.pdf?.close();
		this.pdf = undefined;
	}
}

export class RuleShelf {
	open = $state.raw<OpenBook>();
	/** The pages, a search of them, or all of them small. */
	view = $state<'read' | 'search' | 'pages'>('read');
	query = $state('');
	#wide = $state(readStored(WIDE_KEY) !== false);
	readonly #code: () => string | undefined;

	constructor(code: () => string | undefined) {
		this.#code = code;
	}

	/** Beside a game it has the room to read a page; remembered on the device. */
	get wide(): boolean {
		return this.#wide;
	}
	set wide(wide: boolean) {
		this.#wide = wide;
		writeStored(WIDE_KEY, wide ? undefined : false);
	}

	/** Opens a book where it was left, or at `page`. */
	read(book: TableBook | undefined, page?: number): void {
		if (book?.id === this.open?.book.id) {
			if (page) {
				this.view = 'read';
				this.open?.go(page);
			}
			return;
		}
		this.open?.close();
		this.open = book && new OpenBook(book, this.#code(), page);
		this.view = 'read';
		this.query = '';
	}
}

/** What a rulebook is called; one with no name of its own, by its place among them. */
export function bookName(books: readonly TableBook[], book: TableBook): string {
	if (book.name) return book.name;
	if (books.length === 1) return t('rulebooks.one');
	return t('rulebooks.numbered', { number: books.indexOf(book) + 1 });
}
