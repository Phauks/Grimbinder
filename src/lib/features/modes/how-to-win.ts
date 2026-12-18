import type { GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { shownParts } from './approved-about.ts';
import { showsOwnWording } from './own-wording.svelte.ts';

/**
 * The win conditions a game mode and its special rules write for themselves, as How to win
 * lists them: only the Storyteller instructions that may show (approved, or own wording), by
 * the mode or rule's name. The usual "as usual" win has no line.
 */
export function modeWins(
	mode: GameMode,
	rules: readonly SpecialRule[]
): { name: string; text: string }[] {
	return [mode, ...rules].flatMap((m) => {
		const win = shownParts(m.id, m.setup, showsOwnWording(m)).winConditions;
		const text = win && 'instructions' in win ? win.instructions : undefined;
		return typeof text === 'string' && text ? [{ name: m.name, text }] : [];
	});
}
