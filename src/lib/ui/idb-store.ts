/**
 * One IndexedDB object store, for data too big for localStorage (pictures, packs of art or
 * sounds). The database is opened once and kept open; Settings > Data deleting it closes it, and
 * the next call opens it afresh. Each store keeps its records under keys given on write.
 */

import { inPlace } from './storage-slot.ts';
import { mediaChanged } from './media-index.ts';

export interface IdbStore {
	/** Runs one request in its own transaction and gives its result once the transaction ends. */
	run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T>;
}

/** The object store `storeName` in database `dbName` (version 1, created on first open). */
export function idbStore(dbName: string, storeName: string): IdbStore {
	let db: Promise<IDBDatabase> | undefined;
	function open(): Promise<IDBDatabase> {
		db ??= new Promise((resolve, reject) => {
			const request = indexedDB.open(inPlace(dbName), 1);
			request.onupgradeneeded = () => request.result.createObjectStore(storeName);
			request.onsuccess = () => {
				const opened = request.result;
				// Settings > Data deleting the database: let it, and open it afresh next time.
				opened.onversionchange = () => {
					opened.close();
					db = undefined;
				};
				resolve(opened);
			};
			request.onerror = () => {
				db = undefined;
				reject(request.error);
			};
		});
		return db;
	}

	return {
		async run(mode, act) {
			const tx = (await open()).transaction(storeName, mode);
			const request = act(tx.objectStore(storeName));
			return new Promise((resolve, reject) => {
				tx.oncomplete = () => resolve(request.result);
				tx.onerror = () => reject(tx.error);
				tx.onabort = () => reject(tx.error);
			});
		}
	};
}

/** Files kept by id as their text, listed by name. */
export interface FileStore<F> {
	/** Every file that still reads, by name. */
	readAll(): Promise<F[]>;
	/** Saves a file, replacing one with the same id. */
	write(file: F): Promise<void>;
	remove(id: string): Promise<void>;
	ids(): Promise<string[]>;
	/** The text a file is stored as, as it is. */
	text(id: string): Promise<string | undefined>;
	/** The file in stored text, or undefined when this build doesn't read it. */
	parse(text: unknown): F | undefined;
}

/**
 * Files (art packs, sound packs) kept in an IndexedDB store as their file text and read back
 * through `read`, so a file in another format, which `read` turns down, simply isn't listed.
 */
export function fileStore<F extends { id: string; name: string }>(options: {
	dbName: string;
	storeName: string;
	/** What its files are called in the media index, `<media>:<id>`, to follow the account. */
	media: string;
	/** The file in parsed JSON, or undefined when it isn't one this build reads. */
	read: (json: unknown, size: number) => F | undefined;
	/** The text a file is stored as. */
	text: (file: F) => string;
}): FileStore<F> {
	const store = idbStore(options.dbName, options.storeName);
	function parse(text: unknown): F | undefined {
		if (typeof text !== 'string') return undefined;
		try {
			return options.read(JSON.parse(text), text.length);
		} catch {
			return undefined;
		}
	}
	return {
		async readAll() {
			const texts = await store.run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>);
			return texts
				.map(parse)
				.filter((file): file is F => !!file)
				.sort((a, b) => a.name.localeCompare(b.name));
		},
		async write(file) {
			await store.run('readwrite', (s) => s.put(options.text(file), file.id));
			mediaChanged(`${options.media}:${file.id}`);
		},
		async remove(id) {
			await store.run('readwrite', (s) => s.delete(id));
			mediaChanged(`${options.media}:${id}`);
		},
		async ids() {
			return (await store.run('readonly', (s) => s.getAllKeys())).map(String);
		},
		async text(id) {
			const text = await store.run('readonly', (s) => s.get(id) as IDBRequest<unknown>);
			return typeof text === 'string' ? text : undefined;
		},
		parse
	};
}
