import { getContext, setContext } from 'svelte';

/**
 * The game the Mode builder's file is for, to the fields deep inside it, such as Choose
 * characters listing that game's characters (Trevor, 2026-12-18: builders "choose the game it is
 * built for"). Undefined: a game of one's own, or none chosen.
 */
const KEY = Symbol('mode-builder-game');

export function provideBuilderGame(get: () => string | undefined): void {
	setContext(KEY, get);
}

export function builderGame(): string | undefined {
	return getContext<(() => string | undefined) | undefined>(KEY)?.();
}
