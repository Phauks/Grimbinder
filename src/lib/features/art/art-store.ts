/**
 * The art packs added on this device, in IndexedDB (a pack holding its pictures can be a few
 * MB, far past what localStorage takes). Each is stored as its file text and read back through
 * core's `readArtPack`, so a pack in another format simply isn't listed.
 */
import { artPackText, readArtPack, type ArtPack } from '#lib/core/art/art-pack.ts';

export const ART_DB_NAME = 'grim-games-art';
const STORE = 'packs';

let db: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
	db ??= new Promise((resolve, reject) => {
		const request = indexedDB.open(ART_DB_NAME, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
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

async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
	const tx = (await open()).transaction(STORE, mode);
	const request = act(tx.objectStore(STORE));
	return new Promise<T>((resolve, reject) => {
		tx.oncomplete = () => resolve(request.result);
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error);
	});
}

function parse(text: unknown): ArtPack | undefined {
	if (typeof text !== 'string') return undefined;
	try {
		const read = readArtPack(JSON.parse(text), text.length);
		return read.ok ? read.pack : undefined;
	} catch {
		return undefined;
	}
}

/** Every pack on this device, by name. */
export async function readPacks(): Promise<ArtPack[]> {
	const texts = await run('readonly', (store) => store.getAll() as IDBRequest<unknown[]>);
	return texts
		.map(parse)
		.filter((pack): pack is ArtPack => !!pack)
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** Saves a pack, replacing one with the same id. */
export async function writePack(pack: ArtPack): Promise<void> {
	await run('readwrite', (store) => store.put(artPackText(pack), pack.id));
}

export async function deletePack(id: string): Promise<void> {
	await run('readwrite', (store) => store.delete(id));
}
