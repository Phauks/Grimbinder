/**
 * What the app keeps on this device, and clearing it (Settings > Data, Trevor 2026-10-16).
 *
 * Every clear ends with a page reload, so each feature's store starts again from what is left.
 * The stores that hold a database connection close it when it is deleted (`onversionchange`
 * in idb-store.ts, script-library.ts and notebook-store.svelte.ts); a reload releases any
 * other, so a deletion that was waiting on it finishes before the app opens it again.
 */
import { DB_NAME as GAMES_DB } from '#lib/features/game/db-name.ts';
import { nameHere } from '#lib/ui/storage-places.ts';
import { inPlace, SLOTS_KEY } from '#lib/ui/storage-slot.ts';
import { SCRIPTS_DB_NAME } from '#lib/features/scripts/db-name.ts';

/** Every key and database name the app writes starts with this. */
const APP_PREFIX = 'grim-games';

/** The player view's notebook database (src/lib/features/player/notebook-store.svelte.ts). */
const NOTES_DB = 'grim-games-player';

/** The databases Settings > Data lists by name, as they are called for the account in use. */
export const databases = {
	games: inPlace(GAMES_DB),
	notes: inPlace(NOTES_DB),
	scripts: inPlace(SCRIPTS_DB_NAME)
};

export interface StorageUse {
	/** Bytes used by this site on this device, or null when the browser doesn't say. */
	total: number | null;
	/** Saved data (IndexedDB), when the browser breaks it down (Chromium only). */
	saved: number | null;
	/** The offline copy of the app and stored icons (Cache Storage), likewise. */
	offline: number | null;
}

type Estimate = StorageEstimate & { usageDetails?: Record<string, number> };

export async function storageUse(): Promise<StorageUse> {
	try {
		const estimate = (await navigator.storage?.estimate?.()) as Estimate | undefined;
		const details = estimate?.usageDetails;
		return {
			total: estimate?.usage ?? null,
			saved: details ? (details.indexedDB ?? 0) : null,
			offline: details ? (details.caches ?? 0) + (details.serviceWorkerRegistrations ?? 0) : null
		};
	} catch {
		return { total: null, saved: null, offline: null };
	}
}

function deleteDatabase(name: string): Promise<void> {
	return new Promise((resolve) => {
		const request = indexedDB.deleteDatabase(name);
		request.onsuccess = () => resolve();
		request.onerror = () => resolve();
		// Another tab still has it open: the deletion finishes when that closes or reloads.
		request.onblocked = () => resolve();
	});
}

/** Removes localStorage keys that match, leaving the rest. */
export function removeKeys(storage: Storage, matches: (key: string) => boolean): void {
	const keys: string[] = [];
	for (let i = 0; i < storage.length; i++) {
		const key = storage.key(i);
		if (key !== null && matches(key)) keys.push(key);
	}
	for (const key of keys) storage.removeItem(key);
}

const isAppName = (name: string) => name === APP_PREFIX || /^grim-games[:.-]/.test(name);

/**
 * True for a key or database this app wrote (`grim-games:…`, `grim-games.…`, `grim-games-…`) for
 * the account in use, or for the whole device: never another account's (storage-slot.ts).
 */
export function isAppKey(key: string): boolean {
	const name = nameHere(key);
	return name !== undefined && name !== SLOTS_KEY && isAppName(name);
}

/** The same for every account on this device. */
export function isAnyAppKey(key: string): boolean {
	return isAppName(key.replace(/^@[^:]*:/, ''));
}

/** Every database of the app's that matches. */
export async function databaseNames(matches: (name: string) => boolean): Promise<string[]> {
	const listed = (await indexedDB.databases?.().catch(() => [])) ?? [];
	return listed.map((db) => db.name ?? '').filter(matches);
}

/** Deletes everything in the place of an account that was deleted (`forgetPlaceOf`). */
export async function clearPlace(prefix: string): Promise<void> {
	const inIt = (name: string) => name.startsWith(prefix);
	removeKeys(localStorage, inIt);
	await clearDatabases(await databaseNames(inIt));
}

export async function clearDatabases(names: readonly string[]): Promise<void> {
	await Promise.all(names.map(deleteDatabase));
}

/** Reloads so every store starts again from what is left. */
export function reloadApp(): void {
	location.reload();
}
