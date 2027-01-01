/**
 * The player's notebook, kept in this browser's IndexedDB (database `grim-games-player`, one
 * record per script). Notes are private to the player: they go nowhere but their own account,
 * when they are signed in (notes-sync.svelte.ts).
 *
 * The database is separate from the Storyteller's saved games (`grim-games`) so the two
 * never share a schema upgrade, and so player mode never reads Storyteller state.
 */
import { inPlace } from '#lib/ui/storage-slot.ts';
import {
	addNote,
	deleteNote,
	emptyNotebook,
	mergeNotebooks,
	readNotebook,
	updateNote,
	type PlayerNotebook
} from './notebook.ts';
import type { NoteTime } from './note-time.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

/** The player view's own database; Settings > Data clears it by this name. */
const DB_NAME = 'grim-games-player';
const DB_VERSION = 1;
const NOTEBOOKS = 'notebooks';
const SAVE_DELAY_MS = 300;

let db: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
	db ??= new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open(inPlace(DB_NAME), DB_VERSION);
		request.onupgradeneeded = () => {
			if (!request.result.objectStoreNames.contains(NOTEBOOKS))
				request.result.createObjectStore(NOTEBOOKS, { keyPath: 'scriptKey' });
		};
		request.onsuccess = () => {
			const opened = request.result;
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

async function read(key: string): Promise<unknown> {
	const store = (await open()).transaction(NOTEBOOKS).objectStore(NOTEBOOKS);
	return new Promise((resolve, reject) => {
		const request = store.get(key);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

/** Told after each change is stored here, from this device or another of the account's. */
// Not shown anywhere, so not reactive.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const onStored = new Set<() => void>();

async function put(book: PlayerNotebook): Promise<void> {
	const tx = (await open()).transaction(NOTEBOOKS, 'readwrite');
	tx.objectStore(NOTEBOOKS).put(book);
	await new Promise<void>((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	for (const told of onStored) told();
}

let onWrite: ((book: PlayerNotebook) => void) | undefined;

async function write(book: PlayerNotebook): Promise<void> {
	const plain = $state.snapshot(book);
	await put(plain);
	onWrite?.(plain);
}

/** Notebooks on screen now, by key: another device's notes show in them as they arrive. */
// Not shown anywhere, so not reactive.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const opened = new Map<string, NotebookState>();

/** Every notebook on this device, for account sync (notes-sync.svelte.ts). */
export const notebooks = {
	async all(): Promise<PlayerNotebook[]> {
		const store = (await open()).transaction(NOTEBOOKS).objectStore(NOTEBOOKS);
		return new Promise((resolve, reject) => {
			const request = store.getAll() as IDBRequest<unknown[]>;
			request.onsuccess = () =>
				resolve(request.result.map(readNotebook).filter((book) => book !== undefined));
			request.onerror = () => reject(request.error);
		});
	},
	/** One script's notebook as it is now, with what was just typed; none when it has no notes. */
	async of(key: string): Promise<PlayerNotebook | undefined> {
		if (waiting.has(key)) await opened.get(key)?.save();
		return readNotebook(await read(key));
	},
	/** Runs `listener` after every change made here is stored. */
	onChange(listener: (book: PlayerNotebook) => void): void {
		onWrite = listener;
	},
	/** Runs `listener` after any notebook here changes; returns what stops it. */
	onStored(listener: () => void): () => void {
		onStored.add(listener);
		return () => void onStored.delete(listener);
	},
	/** Stores and shows the account's notebook in place of `before`, what this device had. */
	async show(book: PlayerNotebook, before: PlayerNotebook | undefined): Promise<void> {
		opened.get(book.scriptKey)?.arrived(book, before);
		await put(book);
	}
};

/**
 * Each notebook's save still waiting for its delay, by key. Deleting a notebook drops it, so a
 * save from a view just closed can't bring the notes back after they were thrown away (the grim
 * cover's Player view, closed at once with Reduce motion on).
 */
// Not shown anywhere, so not reactive.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const waiting = new Map<string, () => void>();

/** Deletes one notebook from this device: the grim cover's, which starts blank each time. */
export async function deleteNotebook(key: string): Promise<void> {
	waiting.get(key)?.();
	const tx = (await open()).transaction(NOTEBOOKS, 'readwrite');
	tx.objectStore(NOTEBOOKS).delete(key);
	await new Promise<void>((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

/** A reactive notebook for one script, saved shortly after every change. */
export class NotebookState {
	book = $state<PlayerNotebook>() as PlayerNotebook;
	/** False until the saved notebook (if any) has been read. */
	ready = $state(false);
	/** Set when this browser has no usable IndexedDB (e.g. some private modes). */
	saveError = $state(false);
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(readonly key: string) {
		this.book = emptyNotebook(key);
	}

	async load(): Promise<void> {
		try {
			const saved = readNotebook(await read(this.key));
			if (saved && saved.scriptKey === this.key) this.book = saved;
			opened.set(this.key, this);
		} catch (e) {
			// The panel says this browser cannot save, so only logged. IndexedDB errors carry
			// no notebook content (notes never go into an error).
			reportError(e, { area: 'play', notify: false });
			this.saveError = true;
		}
		this.ready = true;
	}

	#change(next: PlayerNotebook) {
		this.book = { ...next, updatedAt: Date.now() };
		clearTimeout(this.#timer);
		const timer = setTimeout(() => void this.save(), SAVE_DELAY_MS);
		this.#timer = timer;
		waiting.set(this.key, () => {
			clearTimeout(timer);
			waiting.delete(this.key);
		});
	}

	/** Saves it now rather than after the delay; resolves to whether it landed. */
	async save(): Promise<boolean> {
		waiting.get(this.key)?.();
		try {
			await write(this.book);
			this.saveError = false;
		} catch (e) {
			reportError(e, { area: 'play', notify: false });
			this.saveError = true;
		}
		return !this.saveError;
	}

	/** Another device's version: shown as it is, or with what was just typed here put into it. */
	arrived(book: PlayerNotebook, before: PlayerNotebook | undefined): void {
		if (waiting.has(this.key))
			this.#change(mergeNotebooks(before, $state.snapshot(this.book), book));
		else this.book = book;
	}

	/** Adds an empty note, written at `time`, and returns its id. */
	addNote(time?: NoteTime): string {
		const { book, noteId } = addNote(this.book, time);
		this.#change(book);
		return noteId;
	}
	updateNote(noteId: string, patch: { title?: string; text?: string; hidden?: boolean }) {
		this.#change(updateNote(this.book, noteId, patch));
	}
	deleteNote(noteId: string) {
		this.#change(deleteNote(this.book, noteId));
	}
}
