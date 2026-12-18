import type { Page } from '@playwright/test';

/**
 * A game as the device stores it: its saved record and the device's own notes about it.
 * Taken once a test's first walk through New game reaches the board.
 */
interface Snapshot {
	gameId: string;
	record: string;
	storage: [string, string][];
}

/** Snapshots by what made them, kept for the worker's life: each test gets a fresh browser. */
const snapshots = new Map<string, Snapshot>();

/**
 * Opens a new game on the board without walking New game again: the first test in a worker to
 * ask for `key` walks it with `create`, and every later one gets a copy of the game that walk
 * saved, under a new id. Walking New game to the board takes about 2.7 s a test on CI (the
 * e2e analysis, 2026-12-18); New game's own tests still walk it.
 */
export async function savedGame(page: Page, key: string, create: () => Promise<void>) {
	const known = snapshots.get(key);
	if (known) return restore(page, known);
	await create();
	snapshots.set(key, await snapshot(page));
}

async function snapshot(page: Page): Promise<Snapshot> {
	const gameId = new URL(page.url()).pathname.split('/')[2];
	const found = await page.evaluate(
		(id) =>
			new Promise<{ record: string; storage: [string, string][] }>((resolve, reject) => {
				const open = indexedDB.open('grim-games');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const get = open.result.transaction('games', 'readonly').objectStore('games').get(id);
					get.onerror = () => reject(get.error);
					get.onsuccess = () => {
						open.result.close();
						// Only what belongs to this game: the test's own settings stay as they are.
						const storage = Object.entries(localStorage).filter(
							([name, value]) => name.includes(id) || value.includes(id)
						);
						resolve({ record: JSON.stringify(get.result), storage });
					};
				};
			}),
		gameId
	);
	return { gameId, ...found };
}

async function restore(page: Page, { gameId, record, storage }: Snapshot) {
	const id = crypto.randomUUID();
	const swap = (text: string) => text.replaceAll(gameId, id);
	// Any page of the app's origin reaches its storage; the health check loads nothing else.
	await page.goto('/api/health');
	await page.evaluate(
		({ record, storage }) =>
			new Promise<void>((resolve, reject) => {
				for (const [name, value] of storage) localStorage.setItem(name, value);
				// The app's own database and store (features/game/idb-store.ts), made if this is
				// the browser's first visit.
				const open = indexedDB.open('grim-games', 1);
				open.onupgradeneeded = () => {
					if (!open.result.objectStoreNames.contains('games'))
						open.result.createObjectStore('games', { keyPath: 'gameId' });
				};
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const tx = open.result.transaction('games', 'readwrite');
					tx.objectStore('games').put(JSON.parse(record));
					tx.oncomplete = () => {
						open.result.close();
						resolve();
					};
					tx.onerror = () => reject(tx.error);
				};
			}),
		{ record: swap(record), storage: storage.map(([name, value]) => [swap(name), swap(value)]) }
	);
	await page.goto(`/grimoire/${id}`);
}
