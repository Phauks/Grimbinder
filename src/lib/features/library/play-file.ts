import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { ownGameValue } from '#lib/features/modes/game-choice.ts';
import { ownGameFile } from '#lib/features/modes/script-choices.svelte.ts';
import { saveDraft, type NewGameDraft } from '#lib/features/modes/new-game-draft.ts';
import type { DesignerFile } from './mode-items.ts';

/** New game's choices with only this game, game mode or special rule chosen. */
export function draftOf(file: DesignerFile): NewGameDraft {
	if (file.kind === 'game') return { game: ownGameValue(file.id) };
	// The game it is for, so New game starts on that game.
	const game = file.games.map(({ id }) => ownGameValue(id)).find(ownGameFile);
	return file.kind === 'special-rule' ? { game, ruleIds: [file.id] } : { game, modeId: file.id };
}

async function openNewGame(draft: NewGameDraft): Promise<void> {
	saveDraft(draft, true);
	await goto(`${resolve('/new-game')}#back` as ResolvedPathname);
}

/**
 * Play on a game, game mode or special rule (Trevor, 2026-12-23): New game opens with it chosen,
 * the way it puts its choices back after Back.
 */
export const playFile = (file: DesignerFile): Promise<void> => openNewGame(draftOf(file));

/** The same for a game by its value in New game's list (`gameOptions`), as Home's tiles do. */
export const playGame = (game: string): Promise<void> => openNewGame({ game });
