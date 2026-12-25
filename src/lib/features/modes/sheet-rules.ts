import { STANDARD, type GameMode, type StackedPick } from '#lib/core/modes/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import type { PublicRule } from '#lib/core/sync/public-projection.ts';
import { picksOf } from './game-mode.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';
import { winText } from './how-to-win.ts';
import { shownAbout } from './own-wording.svelte.ts';

/**
 * What a copy of the script lists under Jinxes (Trevor, 2026-10-24: "any special game mode or
 * special rules should popualte as well. Perhaps a new section beneath Jinx, for all
 * screens"): the mode unless Standard, then each pick on it, with the About text it may show and
 * the win conditions it writes for itself.
 */
export function sheetRules(mode: GameMode, rules: readonly StackedPick[]): PublicRule[] {
	return [...(mode.id === STANDARD.id ? [] : [mode]), ...rules].map((m) => {
		const text = shownAbout(m);
		const win = winText(m);
		return { id: m.id, name: m.name, ...(text ? { text } : {}), ...(win ? { win } : {}) };
	});
}

/** The same for a game, from the mode it was started in. */
export function gameSheetRules(game: Pick<Game, 'gameId' | 'rules'>): PublicRule[] {
	return sheetRules(modeOfRecord(readGameMode(game.gameId)), picksOf(game));
}
