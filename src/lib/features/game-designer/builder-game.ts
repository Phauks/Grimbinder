import { getContext, setContext } from 'svelte';
import type { Character } from '#lib/core/data/index.ts';

/**
 * The game the Game designer's file is for, to the fields deep inside it, such as Choose
 * characters listing that game's characters (Trevor, 2026-12-18: builders "choose the game it is
 * built for"), and a game of one's own's characters, once it holds any. Undefined: neither.
 */
interface BuilderGame {
	/** The id of the game the app plays that the file changes. */
	id?: string;
	/** What a game of one's own holds. */
	cast?: readonly Character[];
}
const KEY = Symbol('game-designer-game');

export function provideBuilderGame(get: () => BuilderGame): void {
	setContext(KEY, get);
}

export function builderGame(): BuilderGame {
	return getContext<(() => BuilderGame) | undefined>(KEY)?.() ?? {};
}
