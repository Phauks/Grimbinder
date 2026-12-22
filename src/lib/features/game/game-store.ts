/**
 * This device's saved games. On its own, apart from the open game (`session.svelte.ts`), so a
 * screen that only lists them (Home, Join game) doesn't load the game engine.
 */
import { MemoryGameStore, type GameStore } from '#lib/core/engine/persistence.ts';
import { IdbGameStore } from './idb-store.ts';
import { savedGameChanges } from './saved-game-changes.ts';

let deviceStore: GameStore | undefined;
let defaultStore: GameStore | undefined;

/**
 * The saved games themselves: IndexedDB, or memory when the browser has none. Only account
 * sync writes here directly, as what it writes came from the account.
 */
export function deviceGameStore(): GameStore {
	deviceStore ??= globalThis.indexedDB ? new IdbGameStore() : new MemoryGameStore();
	return deviceStore;
}

/** Saved games on this device; each save and delete is noted for the account. */
export function gameStore(): GameStore {
	const device = deviceGameStore();
	defaultStore ??= {
		load: (gameId) => device.load(gameId),
		list: () => device.list(),
		ids: () => device.ids(),
		async save(saved) {
			await device.save(saved);
			savedGameChanges.changed(saved.gameId);
		},
		async delete(gameId) {
			await device.delete(gameId);
			savedGameChanges.deleted(gameId);
		}
	};
	return defaultStore;
}
