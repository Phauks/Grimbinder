import type { GameMode, StackedPick } from '#lib/core/modes/index.ts';

/**
 * The win conditions a game mode and its special rules write for themselves, as Win Conditions
 * lists them: their Storyteller instructions, by the mode or rule's name. The usual "as
 * usual" win has no line.
 */
export function modeWins(
	mode: GameMode,
	rules: readonly StackedPick[]
): { name: string; text: string }[] {
	return [mode, ...rules].flatMap((m) => {
		const text = winText(m);
		return text ? [{ name: m.name, text }] : [];
	});
}

/** The win conditions one mode or special rule writes for itself. */
export function winText(m: GameMode | StackedPick): string | undefined {
	const win = m.setup.winConditions;
	const text = win && 'instructions' in win ? win.instructions : undefined;
	return typeof text === 'string' && text ? text : undefined;
}
