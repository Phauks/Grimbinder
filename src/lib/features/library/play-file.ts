import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { isTableFile } from '#lib/core/modes/index.ts';
import { OWN_GAME } from '#lib/features/modes/custom-games.svelte.ts';
import { firstChoiceOf } from '#lib/features/modes/game-choice.ts';
import { saveDraft, type NewGameDraft } from '#lib/features/modes/new-game-draft.ts';
import type { DesignerFile } from './mode-items.ts';

/** New game's choices with only this game, game mode or special rule chosen. */
export function draftOf(file: DesignerFile): NewGameDraft {
	if (file.kind !== 'game') {
		// A script of the game it is for, so New game starts on that game.
		const edition = firstChoiceOf(file.games[0]?.id ?? MAIN_GAME.id);
		return file.kind === 'special-rule'
			? { edition, ruleIds: [file.id] }
			: { edition, modeId: file.id };
	}
	const own = `${OWN_GAME}${file.id}`;
	return isTableFile(file) ? { table: own } : { edition: own };
}

/**
 * Play on a game, game mode or special rule (Trevor, 2026-12-23): New game opens with it chosen,
 * the way it puts its choices back after Back.
 */
export async function playFile(file: DesignerFile): Promise<void> {
	saveDraft(draftOf(file), true);
	await goto(`${resolve('/new')}#back` as ResolvedPathname);
}
