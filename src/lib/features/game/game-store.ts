/**
 * This device's saved games. On its own, apart from the open game (`session.svelte.ts`), so a
 * screen that only lists them (Home, Join game) doesn't load the game engine.
 */
import { MemoryGameStore, type GameStore } from '#lib/core/engine/persistence.ts';
import { IdbGameStore } from './idb-store.ts';

let defaultStore: GameStore | undefined;

/** Saved games on this device: IndexedDB, or memory when the browser has none. */
export function gameStore(): GameStore {
	defaultStore ??= globalThis.indexedDB ? new IdbGameStore() : new MemoryGameStore();
	return defaultStore;
}
