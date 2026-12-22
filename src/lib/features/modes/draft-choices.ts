import type { JinxedPairs } from '#lib/core/modes/index.ts';

/** The Storyteller's choices for a game mode that drafts characters, set on New game. */
export interface DraftChoices {
	/** Role Recycling (Trevor, 2026-10-18); unset, the mode's own. */
	roleRecycling?: boolean;
	jinxedPairs: JinxedPairs;
	ivoryDraft: boolean;
	marionette: boolean;
	/** One character type per offer; unset, the mode's own. */
	oneTypePerOffer?: boolean;
	dealsRequired: boolean;
}

export const NEW_DRAFT: DraftChoices = {
	jinxedPairs: 'allow',
	ivoryDraft: false,
	marionette: false,
	dealsRequired: true
};
