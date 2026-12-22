/**
 * The modes and rules the games of one's own on this device come with (Trevor, 2026-12-22), as New
 * game and the board list and play them: files of their own, each for the game that holds it.
 */
import { gamePicks, type GameMode, type SpecialRule } from '#lib/core/modes/index.ts';
import { customGames } from './custom-games.svelte.ts';

const heldPicks = () => customGames.list.flatMap(gamePicks);

export const heldModes = (): GameMode[] =>
	heldPicks().filter((p): p is GameMode => p.kind !== 'special-rule');

export const heldRules = (): SpecialRule[] =>
	heldPicks().filter((p): p is SpecialRule => p.kind === 'special-rule');
