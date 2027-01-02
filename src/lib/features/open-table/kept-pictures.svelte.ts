/**
 * The pictures of tables made here (plan M254), on this device by the SHA-256 of their bytes, and
 * in its account (kind media). One is a draft's until the table it is on is saved, so the account
 * never keeps what nobody did; one no table has any more goes back to being a draft's, which Undo
 * may still want, and is cleared away when the maker next opens (`clearUp`).
 */
import { SvelteMap } from 'svelte/reactivity';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	keptHash,
	keptIn,
	keptName,
	type PackedPicture
} from '#lib/core/open-table/kept-pictures.ts';
import type { SavedTable } from '#lib/core/open-table/table-file.ts';
import { idbStore } from '#lib/ui/idb-store.ts';
import { mediaChanged } from '#lib/ui/media-index.ts';

interface Kept {
	hash: string;
	picture: Blob;
	draft?: true;
}

const store = idbStore('grim-games-table-pictures', 'pictures');
const get = (hash: string) =>
	store.run<Kept | undefined>('readonly', (kept) => kept.get(hash)).catch(() => undefined);
const put = (kept: Kept) => store.run('readwrite', (all) => all.put(kept, kept.hash));
const all = () => store.run<Kept[]>('readonly', (kept) => kept.getAll());
const remove = (hash: string) => store.run('readwrite', (kept) => kept.delete(hash));
const changed = (hash: string) => mediaChanged(`table-picture:${hash}`);

class KeptPictures {
	readonly #urls = new SvelteMap<string, string>();

	readonly #asked = new Set<string>();

	/** Where a table's picture loads from: its link, or this device; nothing until it is read. */
	urlOf = (file: string): string => {
		const hash = keptHash(file);
		if (!hash) return file;
		const url = this.#urls.get(hash);
		if (!url) void this.#show(hash);
		return url ?? '';
	};

	async #show(hash: string): Promise<void> {
		if (this.#asked.has(hash)) return;
		this.#asked.add(hash);
		const kept = await get(hash);
		if (kept) this.#shown(hash, kept.picture);
	}

	#shown(hash: string, picture: Blob): void {
		if (!this.#urls.has(hash)) this.#urls.set(hash, URL.createObjectURL(picture));
	}

	/** The picture a table's file names; none when it is a link, or isn't here. */
	async read(file: string): Promise<Blob | undefined> {
		const hash = keptHash(file);
		return hash ? (await get(hash))?.picture : undefined;
	}

	/** Keeps a picture for a table being made, and gives its name. Throws when storage is full. */
	async add(picture: Blob): Promise<string> {
		const hash = await sha256Hex(new Uint8Array(await picture.arrayBuffer()));
		if (!(await get(hash))) await put({ hash, picture, draft: true });
		this.#shown(hash, picture);
		return keptName(hash);
	}

	/** Keeps the ones that came inside a table's file, before the table itself. */
	async addPacked(pictures: readonly PackedPicture[]): Promise<void> {
		for (const { type, bytes } of pictures) await this.add(new Blob([bytes], { type }));
	}

	/** A table was saved, or taken away: `before` and `after` are it then and now. */
	async settle(
		before: SavedTable | undefined,
		after: SavedTable | undefined,
		others: readonly SavedTable[]
	): Promise<void> {
		const named = keptIn(after?.pieces ?? []);
		for (const hash of named) await this.#mark(hash, false);
		if (!before) return;
		const gone = [...keptIn(before.pieces)].filter((hash) => !named.has(hash));
		if (!gone.length) return;
		const elsewhere = keptIn(others.flatMap(({ pieces }) => pieces));
		for (const hash of gone) if (!elsewhere.has(hash)) await this.#mark(hash, true);
	}

	async #mark(hash: string, draft: boolean): Promise<void> {
		const kept = await get(hash);
		if (!kept || !!kept.draft === draft) return;
		await put({ hash, picture: kept.picture, ...(draft ? { draft } : {}) });
		changed(hash);
	}

	/** Clears away every draft's picture that none of these texts names. */
	async clearUp(texts: readonly string[]): Promise<void> {
		for (const { hash, draft } of await all().catch(() => []))
			if (draft && !texts.some((text) => text.includes(hash))) await remove(hash);
	}

	/** Each picture of a table as a `data:` address, to put in its file. */
	async packed({ pieces }: SavedTable): Promise<Record<string, string>> {
		const pictures: Record<string, string> = {};
		for (const hash of keptIn(pieces)) {
			const kept = await get(hash);
			if (kept) pictures[hash] = await dataUrl(kept.picture);
		}
		return pictures;
	}

	// ---- For the account (library/media-parts.ts) ----

	async ids(): Promise<string[]> {
		return (await all()).flatMap(({ hash, draft }) => (draft ? [] : hash));
	}
	async saved(hash: string): Promise<Blob | undefined> {
		const kept = await get(hash);
		return kept?.draft ? undefined : kept?.picture;
	}
	async write(hash: string, picture: Blob): Promise<boolean> {
		if ((await sha256Hex(new Uint8Array(await picture.arrayBuffer()))) !== hash) return false;
		await put({ hash, picture });
		// Asked for before it had come.
		if (this.#asked.has(hash)) this.#shown(hash, picture);
		return true;
	}
	async remove(hash: string): Promise<void> {
		await remove(hash);
		changed(hash);
	}
}

const dataUrl = (picture: Blob) =>
	new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error ?? new Error('Picture could not be read'));
		reader.readAsDataURL(picture);
	});

export const keptPictures = new KeptPictures();
