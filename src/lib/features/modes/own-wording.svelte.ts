import {
	gameModeById,
	specialRuleById,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { aboutApproved } from './approved-about.ts';
import { customRules } from './custom-rules.svelte.ts';

/**
 * Whether a mode's own wording (its description, its Storyteller instructions) shows as it
 * is: a file someone added is their own wording, and our own wording setting shows a built-in
 * one's. Otherwise each built-in text waits for Trevor's approval (approved-about.ts).
 */
export function showsOwnWording(mode: GameMode | SpecialRule): boolean {
	return (
		(mode.kind === 'special-rule'
			? // Added here, or brought by a script or a game.
				!specialRuleById(mode.id) || customRules.list.some((r) => r.id === mode.id)
			: !gameModeById(mode.id)) || preferences.current.ownWording
	);
}

/**
 * A mode's or rule's description where it may show. A rule with its author's rule text shows
 * that text, the words Storytellers know it by (Trevor, 2026-10-22: "just use the rules text").
 * Otherwise the description: approved, its own file's, or our own wording on.
 */
export function shownAbout(mode: GameMode | SpecialRule): string | undefined {
	if (mode.setup.text?.length) return mode.setup.text.join(' ');
	return showsOwnWording(mode) || aboutApproved(mode.id, mode.about) ? mode.about : undefined;
}
