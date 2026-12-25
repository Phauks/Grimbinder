import type { GameMode, SpecialRule } from '#lib/core/modes/index.ts';

/**
 * A mode's or rule's description. One with its author's rule text shows that text, the words
 * Storytellers know it by (Trevor, 2026-10-22: "just use the rules text"), else its own
 * description.
 */
export function shownAbout(mode: GameMode | SpecialRule): string | undefined {
	return mode.setup.text?.length ? mode.setup.text.join(' ') : mode.about;
}
