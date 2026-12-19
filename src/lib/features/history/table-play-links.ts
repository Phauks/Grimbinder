/**
 * Where each game played without a board opens, and how one still going is ended from Last
 * game's ⋯ (Delete game), for `table-plays.ts`: each game's entry in `modes/table-games.ts`.
 */
import { tableGame } from '#lib/features/modes/table-games.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { TablePlay } from './table-plays.ts';

/** The game's own screen; none for a game this build no longer plays. */
export const tablePlayHref = (game: string): string | undefined => tableGame(game)?.screen();

/** The game's name, and its players, as Join game's row for it says them. */
export function tablePlayCard(play: TablePlay): { name: string | undefined; line: string } {
	return {
		name: tableGame(play.game)?.name,
		line: t('common.players', { count: play.players })
	};
}

/** Ends the game on this device, as its own screen's New game would clear it. */
export async function endTablePlay(game: string): Promise<void> {
	await tableGame(game)?.clear?.();
}
