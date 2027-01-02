/**
 * The PDFs of rulebooks a room keeps (plan M262), which its host shared from their device. Each is
 * in parts, so neither a request nor a stored value holds a whole book while a game is played. They
 * go with their book, with the table and with the room.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	MAX_SHARED_BYTES,
	type BookFile,
	type TableBook
} from '../src/lib/core/open-table/books.ts';

const PART = 'table:book:';
/** How big each part is, by its hash. */
const PARTS = 'table:books';

/** As many as `MAX_SHARED_BYTES` of whole ones, and more for the last of each book. */
const MAX_PARTS = 120;

type Sizes = Record<string, number>;

const refuse = (status: number, why: string) => new Response(why, { status });

export class RoomBookFiles {
	readonly #storage: DurableObjectStorage;

	constructor(storage: DurableObjectStorage) {
		this.#storage = storage;
	}

	async #sizes(): Promise<Sizes> {
		return (await this.#storage.get<Sizes>(PARTS)) ?? {};
	}

	async put(hash: string, bytes: Uint8Array): Promise<Response> {
		if ((await sha256Hex(bytes)) !== hash) return refuse(400, 'Wrong hash');
		const sizes = await this.#sizes();
		const next = { ...sizes, [hash]: bytes.length };
		const all = Object.values(next);
		if (all.length > MAX_PARTS || all.reduce((sum, size) => sum + size, 0) > MAX_SHARED_BYTES)
			return refuse(507, 'The table is full');
		await this.#storage.put({
			[PART + hash]: bytes.slice(),
			[PARTS]: next
		});
		return new Response(null, { status: 204 });
	}

	async part(hash: string): Promise<Response> {
		const bytes = await this.#storage.get<Uint8Array<ArrayBuffer>>(PART + hash);
		if (!bytes) return refuse(404, 'No such rulebook');
		return new Response(bytes, {
			headers: {
				// Never opened as a page of ours: only the app puts the parts together.
				'Content-Type': 'application/octet-stream',
				'Content-Disposition': 'attachment',
				'Cache-Control': 'private, max-age=3600',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}

	/** Whether every part of it is here, and it is a PDF. */
	async holds({ parts }: BookFile): Promise<boolean> {
		const sizes = await this.#sizes();
		if (!parts.every((part) => Object.hasOwn(sizes, part))) return false;
		const first = await this.#storage.get<Uint8Array>(PART + parts[0]);
		// As readers do, it may have something else ahead of its first line.
		return new TextDecoder('latin1').decode(first?.subarray(0, 1024)).includes('%PDF-');
	}

	/** Deletes every part that none of these books has. */
	async keepOnly(books: readonly TableBook[]): Promise<void> {
		const sizes = await this.#sizes();
		const kept = new Set(books.flatMap((book) => book.file?.parts ?? []));
		const gone = Object.keys(sizes).filter((part) => !kept.has(part));
		if (!gone.length) return;
		for (const part of gone) delete sizes[part];
		await this.#storage.put(PARTS, sizes);
		await this.#storage.delete(gone.map((part) => PART + part));
	}
}
