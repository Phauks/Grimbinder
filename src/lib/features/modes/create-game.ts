import { getContext, setContext } from 'svelte';

/** New game's Create game, for the dialog round it to draw at its foot. */
export interface CreateAction {
	run(): void;
	readonly disabled: boolean;
}

const KEY = Symbol('create-game');

/**
 * Called by a dialog holding New game, which draws Create game in its own actions, always in
 * reach while New game scrolls (first-time walkthrough, Trevor 2026-12-23: it was two screens
 * down).
 */
export function setCreateSlot(take: (action: CreateAction | undefined) => void): void {
	setContext(KEY, take);
}

/** Called by Create game: gives the action to the dialog round it; none on New game's page. */
export function useCreateSlot(): ((action: CreateAction | undefined) => void) | undefined {
	return getContext<((action: CreateAction | undefined) => void) | undefined>(KEY);
}
